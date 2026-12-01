import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Card from '../components/Card'
import RaceControlFeed from '../components/RaceControlFeed'
import WeatherPanel from '../components/WeatherPanel'
import { loadPositions, loadRaceControl, loadTrack, loadTrackStatus, loadWeather } from '../lib/data'
import { dimmed } from '../lib/focus'
import {
  TRACK_STATUS_LABEL,
  buildRaceModel,
  formatClock,
  leaderLapsAt,
  makeProjection,
  positionAt,
  positionCoverage,
  statusAt,
  towerAt,
  type Projection,
  type TowerRow,
} from '../lib/replay'
import { countUntil } from '../lib/raceControl'
import type {
  DriverPositions,
  DriverResult,
  Lap,
  RaceControlMessage,
  SessionMeta,
  Track,
  TrackStatusChange,
  WeatherSample,
} from '../types/data'
import { COMPOUND } from '../lib/tyres'
import type { FocusProps } from './RacePanels'
import { t as tr } from '../lib/i18n'

const SPEEDS = [1, 4, 16]
// O cartão de clima acompanha o replay em passos (as amostras são de 1 por minuto):
// assim ele não redesenha a cada quadro da animação.
const WEATHER_STEP_S = 5

interface Props extends FocusProps {
  path: string
  meta: SessionMeta
  results: DriverResult[]
  laps: Lap[]
  /** Voltas completas do líder no replay (null antes de começar), para o cursor dos gráficos. */
  onLap: (lap: number | null) => void
  /** Tela Sessões em grade: mapa, direção de prova e clima nas áreas map, rc e wx (sem a torre). */
  grid?: boolean
}

interface ReplayData {
  track: Track
  status: TrackStatusChange[]
  positions: DriverPositions[]
  /** null = sessão exportada antes de existir o arquivo */
  weather: WeatherSample[] | null
  raceControl: RaceControlMessage[] | null
}

/** Mapa com replay (8 colunas) e torre de posições (4 colunas), como dois cartões da grade. */
export default function ReplayPanel({ path, ...props }: Props) {
  const replay = props.meta.replay!
  const [data, setData] = useState<ReplayData | null>(null)
  const [loaded, setLoaded] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // estado novo a cada sessão: o pai remonta este componente com key={path}
    let cancelled = false
    const positions = Promise.all(
      replay.drivers.map((d) =>
        loadPositions(path, d).then((p) => {
          if (!cancelled) setLoaded((n) => n + 1)
          return p
        }),
      ),
    )
    Promise.all([loadTrack(path), loadTrackStatus(path), positions, loadWeather(path), loadRaceControl(path)])
      .then(
        ([track, status, positions, weather, raceControl]) =>
          !cancelled && setData({ track, status, positions, weather, raceControl }),
      )
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [path, replay.drivers])

  if (error || !data) {
    return (
      <Card title={tr('Mapa e replay', 'Map and replay')} span={props.grid ? undefined : 12} area={props.grid ? 'map' : undefined} id="replay">
        {error ? (
          <p className="notice error">{error}</p>
        ) : (
          <p className="muted loading">
            {tr('Carregando posições…', 'Loading positions…')} {loaded}/{replay.drivers.length} {tr('pilotos', 'drivers')}
          </p>
        )}
      </Card>
    )
  }
  return <Replay {...props} data={data} />
}

function Replay({ meta, results, laps, data, focus, onToggle, onLap, grid = false }: Omit<Props, 'path'> & { data: ReplayData }) {
  const { start, end } = meta.replay!
  const [t, setT] = useState(start)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(4)

  // Animação: avança o tempo de sessão a cada quadro
  const last = useRef<number | null>(null)
  useEffect(() => {
    if (!playing) return
    let frame = 0
    const tick = (now: number) => {
      const dt = last.current == null ? 0 : (now - last.current) / 1000
      last.current = now
      setT((cur) => {
        const next = cur + dt * speed
        if (next >= end) {
          setPlaying(false)
          return end
        }
        return next
      })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      last.current = null
    }
  }, [playing, speed, end])

  const togglePlay = useCallback(() => {
    setPlaying((p) => {
      if (!p && t >= end) setT(start)
      return !p
    })
  }, [t, end, start])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement).closest('input, select, button')) return
      e.preventDefault()
      togglePlay()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [togglePlay])

  const proj = useMemo(() => makeProjection(data.track), [data.track])
  const model = useMemo(() => buildRaceModel(laps, results), [laps, results])
  const colors = useMemo(() => new Map(results.map((r) => [r.driver, r.teamColor ?? '#888'])), [results])
  const coverage = useMemo(() => positionCoverage(data.positions), [data.positions])

  const outline = useMemo(
    () => data.track.outline.map(([x, y]) => proj.project(x, y).map((v) => v.toFixed(1)).join(',')).join(' '),
    [data.track, proj],
  )
  const finishLine = useMemo(() => {
    const [a, b] = data.track.outline
    const [x0, y0] = proj.project(a[0], a[1])
    const [x1, y1] = proj.project(b[0], b[1])
    const len = Math.hypot(x1 - x0, y1 - y0) || 1
    const nx = (-(y1 - y0) / len) * proj.size * 0.018
    const ny = ((x1 - x0) / len) * proj.size * 0.018
    return { x1: x0 - nx, y1: y0 - ny, x2: x0 + nx, y2: y0 + ny }
  }, [data.track, proj])
  const corners = useMemo(
    () =>
      data.track.corners.map((c) => {
        // rótulo afastado ~50 m do ponto da curva, na direção de `angle`
        const a = (c.angle * Math.PI) / 180
        const [x, y] = proj.project(c.x + 50 * Math.cos(a), c.y + 50 * Math.sin(a))
        return { label: `${c.number}${c.letter ?? ''}`, x, y }
      }),
    [data.track, proj],
  )
  // faixas de bandeira na linha do tempo
  const flagBands = useMemo(() => {
    const out: { from: number; to: number; status: string }[] = []
    data.status.forEach((s, i) => {
      if (s.status === 'green' || s.status === 'unknown') return
      const to = data.status[i + 1]?.time ?? end
      if (to > start && s.time < end) out.push({ from: Math.max(s.time, start), to: Math.min(to, end), status: s.status })
    })
    return out
  }, [data.status, start, end])

  const tower = towerAt(model, t)
  const out = new Set(tower.filter((r) => r.out).map((r) => r.driver))
  const leaderLaps = leaderLapsAt(model, t)
  const finished = leaderLaps >= model.totalLaps
  const status = finished ? 'chequered' : statusAt(data.status, t)
  const currentLap = Math.min(leaderLaps + 1, model.totalLaps)

  // cursor dos gráficos: voltas completas do líder, só depois que o replay sai da largada
  const cursor = t > start ? leaderLaps : null
  useEffect(() => onLap(cursor), [cursor, onLap])

  const jumpLap = (delta: number) => {
    const target = Math.max(0, Math.min(model.totalLaps, leaderLaps + delta))
    setT(target === 0 ? start : model.firstEnd[target] + 0.01)
  }

  // relógio da prova (0:00 = largada) nos horários do feed e do gráfico de clima
  const raceClock = useCallback((v: number) => (v < start ? `-${formatClock(start - v)}` : formatClock(v - start)), [start])
  const messageTime = useCallback((m: RaceControlMessage) => raceClock(m.time), [raceClock])
  const [feedSynced, setFeedSynced] = useState(true)
  const pickMessage = useCallback(
    (m: RaceControlMessage) => {
      setPlaying(false)
      setT(Math.max(start, Math.min(end, m.time)))
    },
    [start, end],
  )

  // quantas mensagens já saíram: só muda quando sai uma nova, então o feed não redesenha a cada quadro
  const rcCount = data.raceControl && feedSynced ? countUntil(data.raceControl, t) : null
  const weatherNow = Math.floor(t / WEATHER_STEP_S) * WEATHER_STEP_S

  const r = proj.size * 0.011
  // pilotos em foco por cima dos outros
  const cars = data.positions
    .filter((p) => !out.has(p.driver))
    .map((p) => ({ driver: p.driver, pos: positionAt(p, t) }))
    .filter((c): c is { driver: string; pos: [number, number] } => c.pos != null)
    .sort((a, b) => Number(focus.includes(a.driver)) - Number(focus.includes(b.driver)))
  const pct = ((t - start) / (end - start)) * 100

  return (
    <>
      <Card
        title={grid ? 'Replay' : tr('Mapa e replay', 'Map and replay')}
        span={grid ? undefined : 8}
        area={grid ? 'map' : undefined}
        id="replay"
        className="replay-card"
        aside={
          <>
            <span className={`flag flag-${status}`}>{TRACK_STATUS_LABEL[status]}</span>
            <span className="lap-count">
              {tr('Volta', 'Lap')} <strong>{currentLap}</strong>/{model.totalLaps}
            </span>
          </>
        }
      >
        {coverage < 0.8 && (
          <p className="notice warn">
            {tr(
              `A fonte só tem a localização dos carros em ${Math.round(coverage * 100)}% desta prova: em boa parte do replay os carros não aparecem no mapa. A torre, as voltas e a telemetria não são afetadas.`,
              `The source only has car positions for ${Math.round(coverage * 100)}% of this session: for much of the replay the cars don’t appear on the map. The tower, laps and telemetry are not affected.`,
            )}
          </p>
        )}
        <svg viewBox={proj.viewBox} className="track-map" role="img" aria-label={tr(`Traçado de ${meta.location}`, `${meta.location} layout`)}>
          <TrackBase outline={outline} finishLine={finishLine} corners={corners} size={proj.size} />
          {cars.map(({ driver, pos }) => {
            const [x, y] = proj.project(pos[0], pos[1])
            const on = focus.includes(driver)
            return (
              <g key={driver} onClick={() => onToggle(driver)} className={`car ${dimmed(focus, driver) ? 'dim' : ''}`}>
                <circle cx={x} cy={y} r={on ? r * 1.5 : r} fill={colors.get(driver)} className={`car-dot ${on ? 'on' : ''}`} strokeWidth={r * 0.3} />
                {on && (
                  <text x={x + r * 2} y={y - r * 1.6} className="car-label" fontSize={proj.size * 0.03}>
                    {driver}
                  </text>
                )}
              </g>
            )
          })}
        </svg>

        <div className="replay-controls">
          <button className="icon-btn" onClick={() => jumpLap(-1)} aria-label={tr('Volta anterior', 'Previous lap')} title={tr('Volta anterior', 'Previous lap')}>
            ⏮
          </button>
          <button className="icon-btn play" onClick={togglePlay} aria-label={playing ? tr('Pausar', 'Pause') : tr('Reproduzir', 'Play')} title={tr('Espaço', 'Space')}>
            {playing ? '❚❚' : '▶'}
          </button>
          <button className="icon-btn" onClick={() => jumpLap(1)} aria-label={tr('Próxima volta', 'Next lap')} title={tr('Próxima volta', 'Next lap')}>
            ⏭
          </button>
          <div className="timeline" style={{ ['--pct' as string]: `${pct}%` }}>
            {flagBands.map((b) => (
              <span
                key={b.from}
                className={`timeline-band flag-${b.status}`}
                style={{ left: `${((b.from - start) / (end - start)) * 100}%`, width: `${((b.to - b.from) / (end - start)) * 100}%` }}
                title={TRACK_STATUS_LABEL[b.status as keyof typeof TRACK_STATUS_LABEL]}
              />
            ))}
            <input
              type="range"
              min={start}
              max={end}
              step={1}
              value={t}
              onChange={(e) => setT(Number(e.target.value))}
              aria-label={tr('Tempo de prova', 'Session time')}
            />
          </div>
          <span className="clock">
            {formatClock(t - start)} <span className="muted">/ {formatClock(end - start)}</span>
          </span>
          <div className="speeds" role="group" aria-label={tr('Velocidade', 'Speed')}>
            {SPEEDS.map((s) => (
              <button key={s} className={s === speed ? 'active' : undefined} onClick={() => setSpeed(s)}>
                {s}×
              </button>
            ))}
          </div>
        </div>
        <p className="foot">
          {tr(
            `Espaço reproduz ou pausa. Clique num carro para pôr o piloto em foco. Traçado da volta ${data.track.referenceLap.lap} de ${data.track.referenceLap.driver}.`,
            `Space plays or pauses. Click a car to focus on that driver. Layout from lap ${data.track.referenceLap.lap} by ${data.track.referenceLap.driver}.`,
          )}
        </p>
      </Card>

      {!grid && (
        <Card title={tr('Torre', 'Tower')} span={4} className="tower-card" aside={<span className="muted">{tr('acompanha o replay', 'follows the replay')}</span>}>
          <Tower rows={tower} focus={focus} onToggle={onToggle} />
        </Card>
      )}

      {data.raceControl && (
        <Card
          title={tr('Direção de prova', 'Race control')}
          help="bandeiras"
          span={grid ? undefined : 8}
          area={grid ? 'rc' : undefined}
          className="rc-card"
          aside={
            <div className="seg" role="group" aria-label={tr('Mensagens mostradas', 'Messages shown')}>
              <button className={feedSynced ? 'active' : undefined} onClick={() => setFeedSynced(true)}>
                {tr('Até o replay', 'Up to the replay')}
              </button>
              <button className={feedSynced ? undefined : 'active'} onClick={() => setFeedSynced(false)}>
                {tr('Prova inteira', 'Whole session')}
              </button>
            </div>
          }
        >
          <RaceControlFeed
            messages={data.raceControl}
            count={rcCount}
            formatTime={messageTime}
            onPick={pickMessage}
            focus={focus}
            onToggle={onToggle}
            teamColors={colors}
          />
          <p className="foot">
            {tr(
              'Clique numa mensagem para levar o replay até ela. Horários no relógio da prova (0:00 = largada).',
              'Click a message to jump the replay to it. Times on the session clock (0:00 = start).',
            )}
          </p>
        </Card>
      )}
      {data.weather && (
        <Card
          title={grid ? tr('Clima na sessão', 'Session weather') : tr('Clima', 'Weather')}
          span={grid ? undefined : 4}
          area={grid ? 'wx' : undefined}
          className="weather-card"
          aside={<span className="muted">{tr('acompanha o replay', 'follows the replay')}</span>}
        >
          <WeatherPanel samples={data.weather} now={weatherNow} formatX={raceClock} />
        </Card>
      )}
    </>
  )
}

/** Parte fixa do mapa (traçado, linha de chegada e número das curvas): não muda durante o replay. */
const TrackBase = memo(function TrackBase({
  outline,
  finishLine,
  corners,
  size,
}: {
  outline: string
  finishLine: { x1: number; y1: number; x2: number; y2: number }
  corners: { label: string; x: number; y: number }[]
  size: Projection['size']
}) {
  return (
    <>
      <polygon points={outline} className="track-outer" strokeWidth={size * 0.024} />
      <polygon points={outline} className="track-inner" strokeWidth={size * 0.006} />
      <line {...finishLine} className="finish-line" strokeWidth={size * 0.005} />
      {corners.map((c) => (
        <text key={c.label} x={c.x} y={c.y} className="corner-label" fontSize={size * 0.022}>
          {c.label}
        </text>
      ))}
    </>
  )
})

const sameRows = (a: TowerRow[], b: TowerRow[]) =>
  a.length === b.length &&
  a.every((r, i) => {
    const o = b[i]
    return (
      r.driver === o.driver &&
      r.gap === o.gap &&
      r.compound === o.compound &&
      r.inPit === o.inPit &&
      r.out === o.out &&
      r.finished === o.finished &&
      r.position === o.position
    )
  })

/** Torre de posições. A ordem só muda quando alguém fecha uma volta ou para nos boxes, não a cada quadro. */
const Tower = memo(
  function Tower({ rows, focus, onToggle }: { rows: TowerRow[]; focus: string[]; onToggle: (d: string) => void }) {
    return (
      <ol className="tower" aria-label={tr('Posições', 'Positions')}>
        {rows.map((row) => {
          const c = row.compound ? COMPOUND[row.compound] : null
          return (
            <li
              key={row.driver}
              className={`${focus.includes(row.driver) ? 'focused' : ''} ${row.out ? 'out' : ''} ${dimmed(focus, row.driver) ? 'dim' : ''}`}
              onClick={() => onToggle(row.driver)}
            >
              <span className="t-pos">{row.out ? '' : row.position}</span>
              <span className="team-bar" style={{ background: row.teamColor ?? 'var(--muted)' }} />
              <span className="t-driver">{row.driver}</span>
              {row.inPit && <span className="pit-tag">PIT</span>}
              {row.finished && !row.out && (
                <span className="fin-tag" aria-label={tr('Terminou', 'Finished')}>
                  🏁
                </span>
              )}
              <span className="t-spacer" />
              {c && !row.out && <span className={`tyre ${c.className}`}>{c.letter}</span>}
              <span className="t-gap">{row.gap}</span>
            </li>
          )
        })}
      </ol>
    )
  },
  (a, b) => a.focus === b.focus && a.onToggle === b.onToggle && sameRows(a.rows, b.rows),
)
