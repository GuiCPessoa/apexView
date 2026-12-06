import { useCallback, useEffect, useMemo, useState } from 'react'
import Card from '../components/Card'
import RaceControlFeed from '../components/RaceControlFeed'
import SessionPicker from '../components/SessionPicker'
import { SectorsStory, TimesStory } from '../components/Story'
import { ShareStory } from '../components/StoryShare'
import WeatherPanel from '../components/WeatherPanel'
import { loadLaps, loadMeta, loadRaceControl, loadResults, loadWeather } from '../lib/data'
import { toggleFocus } from '../lib/focus'
import { neutralizedLaps, pitStops, raceDrivers, totalLaps } from '../lib/race'
import { formatClock } from '../lib/replay'
import { useAsync, type SessionTab } from '../lib/route'
import { latestSession } from '../lib/session'
import { storyFile } from '../lib/stories'
import { shownPair } from '../lib/sessionSummary'
import { similarColors } from '../lib/telemetry'
import { EvolutionChart, SectorsTable } from '../panels/QualiPanels'
import { GapsChart, PitTable, PositionsChart, RaceResults, Strategy } from '../panels/RacePanels'
import ReplayPanel from '../panels/ReplayPanel'
import { PracticeResults, QualifyingResults } from '../panels/ResultsPanels'
import MiniSectorsPanel from '../panels/MiniSectorsPanel'
import { Highlights, SessionBox, SessionDriverCard, SessionDuel, useSessionFacts } from '../panels/SessionPanels'
import TelemetryPanel from '../panels/TelemetryPanel'
import type { DataIndex, DriverResult, Lap, RaceControlMessage, SessionIndexEntry, SessionMeta } from '../types/data'
import { locale, t } from '../lib/i18n'

// links antigos (#/sessao/.../telemetria etc.) rolam até o cartão correspondente
const TAB_ANCHOR: Partial<Record<SessionTab, string>> = {
  race: 'positions',
  laps: 'sectors',
  replay: 'replay',
  telemetry: 'telemetry',
  strategy: 'strategy',
  pits: 'pits',
  duel: 'duel',
  highlights: 'highlights',
}

export default function SessionView({
  path,
  tab,
  focus,
  index,
}: {
  path: string | null
  tab: SessionTab
  /** pilotos em foco vindos do link (ex.: "Na prática" do Guia) */
  focus?: string[]
  index: DataIndex
}) {
  const sessions = index.sessions
  const current = path ?? latestSession(sessions)?.path ?? null
  const entry = sessions.find((s) => s.path === current) ?? null
  const known = entry != null

  const { data, error } = useAsync(
    current && known ? () => Promise.all([loadMeta(current), loadResults(current), loadLaps(current)]) : null,
    [current, known],
  )
  const [meta, results, laps] = data ?? [null, null, null]

  if (sessions.length === 0) {
    return (
      <p className="notice">
        {t('Nenhuma sessão exportada ainda. Rode', 'No session exported yet. Run')} <code>python export_session.py 2024 Monza R</code>{' '}
        {t('em', 'in')} <code>pipeline/</code>.
      </p>
    )
  }

  const ready = meta && results && laps && current && entry
  return (
    <section className="session">
      {/* enquanto carrega, o seletor fica sozinho; depois ele vai para o bloco da sessão */}
      {entry && !ready && <SessionPicker index={index} current={entry} />}
      {!known && <p className="notice">{t(`Sessão ${current} não exportada.`, `Session ${current} not exported.`)}</p>}
      {error && <p className="notice error">{error}</p>}
      {known && !data && !error && <p className="notice">{t('Carregando…', 'Loading…')}</p>}
      {ready && (
        <Dashboard
          key={`${current}?${focus?.join(',') ?? ''}`}
          path={current}
          meta={meta}
          results={results}
          laps={laps}
          tab={tab}
          focus={focus}
          index={index}
          entry={entry}
        />
      )}
    </section>
  )
}


interface DashboardProps {
  path: string
  meta: SessionMeta
  results: DriverResult[]
  laps: Lap[]
  tab: SessionTab
  index: DataIndex
  entry: SessionIndexEntry
  focus?: string[]
}

/** Primeiros colocados (ou mais rápidos, nos treinos): os dois começam em foco. */
function initialFocus(meta: SessionMeta, results: DriverResult[], laps: Lap[]): string[] {
  if (meta.session.startsWith('FP')) {
    const best = new Map<string, number>()
    for (const l of laps) if (l.lapTime != null && !l.deleted && (best.get(l.driver) ?? Infinity) > l.lapTime) best.set(l.driver, l.lapTime)
    return [...best.entries()].sort((a, b) => a[1] - b[1]).slice(0, 2).map(([d]) => d)
  }
  return shownPair([], results).filter((d): d is string => d != null)
}

/**
 * Tela da sessão na mesma grade do Ao vivo: sessão, pilotos em foco, resultado, replay, duelo,
 * destaques, telemetria e direção de prova no topo; as análises da sessão embaixo.
 * Todos os blocos compartilham os pilotos em foco e a volta do replay.
 */
function Dashboard({ path, meta, results, laps, tab, index, entry, focus: linkFocus }: DashboardProps) {
  const [focus, setFocus] = useState<string[]>(() => {
    const known = (linkFocus ?? []).filter((d) => results.some((r) => r.driver === d))
    return known.length ? known.slice(0, 2) : initialFocus(meta, results, laps)
  })
  const [cursorLap, setCursorLap] = useState<number | null>(null)
  const onToggle = useCallback((d: string) => setFocus((f) => toggleFocus(f, d)), [])
  const facts = useSessionFacts(meta, results, laps)
  const isRace = facts.kind === 'race'
  const hasReplay = isRace && meta.replay != null

  useEffect(() => {
    const anchor = TAB_ANCHOR[tab]
    if (!anchor) return
    // espera os cartões carregados de forma assíncrona (replay, telemetria) entrarem na página
    const id = setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 400)
    return () => clearTimeout(id)
  }, [tab])

  // os cartões A e B: os pilotos em foco, completados pelos primeiros
  const base = facts.kind === 'practice' ? facts.ranking.map((r) => r.driver) : []
  const [a, b] = facts.kind === 'practice' ? practicePair(focus, base) : shownPair(focus, results)
  const colorOf = (d: string | null) => (d ? (facts.by.get(d)?.teamColor ?? '#8b8b97') : '#8b8b97')
  const ca = colorOf(a)
  const rawB = colorOf(b)
  const cb = similarColors(ca, rawB) ? '#ececf0' : rawB

  const resultTitle = isRace ? t('Resultado', 'Result') : facts.kind === 'quali' ? t('Classificação', 'Qualifying') : t('Tempos', 'Times')
  return (
    <>
      <div className={`ss-grid ${isRace ? 'race' : 'other'} ${hasReplay ? 'with-replay' : 'no-replay'}`}>
        <SessionBox meta={meta} index={index} entry={entry} laps={laps} />
        <SessionDriverCard driver={a} slot="A" color={ca} facts={facts} />
        <SessionDriverCard driver={b} slot="B" color={cb} facts={facts} />
        <Card
          title={resultTitle}
          area="res"
          className="results-card ss-res"
          help={facts.kind === 'quali' ? 'fim-de-semana' : undefined}
          aside={
            <>
              <span className="muted">{t('clique para pôr em foco', 'click to focus')}</span>
              {!isRace && (
                <ShareStory
                  label={resultTitle}
                  file={storyFile(meta.year, meta.round, meta.session, facts.kind === 'quali' ? 'classificacao' : 'tempos')}
                  render={() => <TimesStory meta={meta} results={results} laps={laps} />}
                />
              )}
            </>
          }
        >
          <div className="lv-scroll">
            {isRace ? (
              <RaceResults results={results} laps={laps} focus={focus} onToggle={onToggle} />
            ) : facts.kind === 'quali' ? (
              <QualifyingResults meta={meta} results={results} focus={focus} onToggle={onToggle} />
            ) : (
              <PracticeResults results={results} laps={laps} focus={focus} onToggle={onToggle} />
            )}
          </div>
        </Card>

        {hasReplay ? (
          <ReplayPanel path={path} meta={meta} results={results} laps={laps} onLap={setCursorLap} focus={focus} onToggle={onToggle} grid />
        ) : (
          <>
            <MiniSectorsPanel path={path} meta={meta} results={results} laps={laps} area="map" />
            <StaticFeeds path={path} laps={laps} results={results} focus={focus} onToggle={onToggle} />
          </>
        )}
        <SessionDuel meta={meta} a={a} b={b} colors={[ca, cb]} facts={facts} />
        <Highlights kind={facts.kind} results={results} laps={laps} />
        <TelemetryPanel path={path} meta={meta} results={results} laps={laps} focus={focus} onFocusChange={setFocus} area="tel" compact />

        <div className="ss-band">
          {isRace
            ? t('Análise da corrida', 'Race analysis')
            : facts.kind === 'quali'
              ? t('Análise da classificação', 'Qualifying analysis')
              : t('Análise do treino', 'Practice analysis')}
        </div>

        {isRace ? (
          <RaceAnalysis meta={meta} path={path} results={results} laps={laps} focus={focus} onToggle={onToggle} cursorLap={cursorLap} mini={hasReplay} />
        ) : (
          <>
            <Card title={t('Evolução da sessão', 'Session progression')} area="evo">
              <EvolutionChart meta={meta} results={results} laps={laps} focus={focus} />
            </Card>
            <Card
              title={t('Melhores voltas e setores', 'Best laps and sectors')}
              area="sec"
              id="sectors"
              help="telemetria"
              aside={
                <ShareStory
                  label={t('Melhores voltas e setores', 'Best laps and sectors')}
                  file={storyFile(meta.year, meta.round, meta.session, 'setores')}
                  render={() => <SectorsStory meta={meta} results={results} laps={laps} />}
                />
              }
            >
              <SectorsTable results={results} laps={laps} focus={focus} onToggle={onToggle} />
            </Card>
          </>
        )}
        <TelemetryPanel path={path} meta={meta} results={results} laps={laps} focus={focus} onFocusChange={setFocus} area="tele" />
      </div>
      <p className="foot">
        {t('Dados', 'Data')}: FastF1 {meta.fastf1Version} · {t('gerado em', 'generated on')} {new Date(meta.generatedAt).toLocaleString(locale())}
      </p>
    </>
  )
}

/** Treinos: o par segue o foco, completado pelos mais rápidos. */
function practicePair(focus: string[], ranking: string[]): [string | null, string | null] {
  const unique = [...new Set([...focus, ...ranking])]
  return [unique[0] ?? null, unique[1] ?? null]
}

function RaceAnalysis({
  meta,
  path,
  results,
  laps,
  focus,
  onToggle,
  cursorLap,
  mini,
}: {
  meta: SessionMeta
  path: string
  results: DriverResult[]
  laps: Lap[]
  focus: string[]
  onToggle: (d: string) => void
  cursorLap: number | null
  /** mini setores aqui embaixo (sem replay, eles já ocupam o lugar do mapa) */
  mini: boolean
}) {
  const drivers = useMemo(() => raceDrivers(results), [results])
  const n = useMemo(() => totalLaps(laps), [laps])
  const bands = useMemo(() => neutralizedLaps(laps), [laps])
  const stops = useMemo(() => pitStops(laps, drivers.map((d) => d.driver)), [laps, drivers])
  const focusProps = { focus, onToggle }
  return (
    <>
      <Card title={t('Posições volta a volta', 'Positions lap by lap')} area="pos" id="positions" help="bandeiras">
        <PositionsChart drivers={drivers} results={results} laps={laps} n={n} bands={bands} cursorLap={cursorLap} {...focusProps} />
      </Card>
      <Card title="Pit stops" area="pits" id="pits" className="ss-pits" help="pit-stop" aside={<span className="muted">{t(`${stops.filter((s) => s.pitLaneTime != null).length} paradas`, `${stops.filter((s) => s.pitLaneTime != null).length} stops`)}</span>}>
        <div className="lv-scroll">
          <PitTable stops={stops} drivers={drivers} {...focusProps} />
        </div>
      </Card>
      <Card title={t('Estratégia de pneus', 'Tyre strategy')} area="strat" id="strategy" help="pneus">
        <Strategy drivers={drivers} laps={laps} n={n} cursorLap={cursorLap} {...focusProps} />
      </Card>
      <Card title={t('Diferença para o líder', 'Gap to leader')} area="gaps" help="telemetria">
        <GapsChart drivers={drivers} laps={laps} n={n} bands={bands} focus={focus} cursorLap={cursorLap} />
      </Card>
      {mini && <MiniSectorsPanel path={path} meta={meta} results={results} laps={laps} area="mini" />}
      {bands.size > 0 && (
        <p className="foot ss-note">
          {t(
            'Faixas amarelas nos gráficos: voltas com safety car (mais forte) ou VSC (mais fraca). Faixa vermelha: bandeira vermelha.',
            'Yellow bands in the charts: laps under safety car (stronger) or VSC (lighter). Red band: red flag.',
          )}
        </p>
      )}
    </>
  )
}

/** Sem replay (treinos, classificação): direção de prova e clima da sessão inteira. */
function StaticFeeds({
  path,
  laps,
  results,
  focus,
  onToggle,
}: {
  path: string
  laps: Lap[]
  results: DriverResult[]
  focus: string[]
  onToggle: (d: string) => void
}) {
  const { data } = useAsync(() => Promise.all([loadRaceControl(path), loadWeather(path)]), [path])
  const [rc, weather] = data ?? [null, null]
  // relógio da sessão a partir da primeira volta registrada
  const t0 = useMemo(() => Math.min(...laps.map((l) => l.startTime ?? Infinity)), [laps])
  const clock = useCallback((t: number) => (Number.isFinite(t0) ? formatClock(t - t0) : formatClock(t)), [t0])
  const messageTime = useCallback((m: RaceControlMessage) => clock(m.time), [clock])
  const colors = useMemo(() => new Map(results.map((r) => [r.driver, r.teamColor])), [results])
  return (
    <>
      <Card title={t('Direção de prova', 'Race control')} area="rc" className="rc-card" help="bandeiras">
        {rc ? (
          <RaceControlFeed messages={rc} count={null} formatTime={messageTime} focus={focus} onToggle={onToggle} teamColors={colors} />
        ) : (
          <p className="muted">{t('Sem mensagens exportadas para esta sessão.', 'No messages exported for this session.')}</p>
        )}
      </Card>
      <Card title={t('Clima na sessão', 'Session weather')} area="wx" className="weather-card">
        {weather ? <WeatherPanel samples={weather} now={null} formatX={clock} /> : <p className="muted">{t('Sem dados de clima.', 'No weather data.')}</p>}
      </Card>
    </>
  )
}
