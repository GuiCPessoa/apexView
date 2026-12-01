import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import Card from '../components/Card'
import {
  countdown,
  isDone,
  nextSession,
  raceDate,
  sessionDate,
  sessionsByDay,
  timelineScale,
  weekendRange,
} from '../lib/calendar'
import { loadCalendar, loadCircuits, loadOutlines, loadStandings } from '../lib/data'
import { routeHref, useAsync } from '../lib/route'
import type { SeasonMapRound } from '../components/SeasonMap'
import type { Calendar, CalendarRound, DataIndex, Outlines, RoundResult, SessionCode } from '../types/data'
import { locale, t } from '../lib/i18n'
import { SESSION_LABEL } from '../lib/session'

// MapLibre só é baixado nesta tela
const SeasonMap = lazy(() => import('../components/SeasonMap'))

const sessionLabel = (code: SessionCode) => SESSION_LABEL[code] ?? code
const shortName = (name: string) => name.replace(/ Grand Prix$/, '')
const dateTime = (d: Date) => d.toLocaleString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const time = (d: Date) => d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })

type Filter = 'all' | 'done' | 'future'

/** Põe o cartão da rodada no meio do trilho. */
function centerCard(rail: HTMLElement | null, round: number, smooth: boolean) {
  const card = rail?.querySelector<HTMLElement>(`[data-round="${round}"]`)
  if (!rail || !card) return
  rail.scrollTo({ left: card.offsetLeft - (rail.clientWidth - card.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'instant' })
}

/** Hora atual, atualizada a cada 30 s (contagem regressiva e rodada seguinte). */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

export default function CalendarView({ year, index }: { year: number; index: DataIndex }) {
  const hasSeason = index.seasons.some((s) => s.year === year)
  const { data, error } = useAsync(
    hasSeason
      ? () =>
          Promise.all([loadCalendar(year), loadStandings(year).catch(() => null), loadOutlines(year), loadCircuits(year)])
      : null,
    [year, hasSeason],
  )
  const now = useNow()
  const [filter, setFilter] = useState<Filter>('all')
  // a rodada escolhida vale só para a temporada em que foi escolhida
  const [choice, setChoice] = useState<{ year: number; round: number } | null>(null)
  const selected = choice?.year === year ? choice.round : null
  const setSelected = (round: number | null) => setChoice(round == null ? null : { year, round })
  const topRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const railRef = useRef<HTMLOListElement>(null)

  const rounds = data?.[0].rounds ?? []
  const nextRound = rounds.find((r) => !isDone(r, now)) ?? null
  const shown = rounds.filter((r) => filter === 'all' || (filter === 'done') === isDone(r, now))
  const shownKey = shown.map((r) => r.round).join(',')

  // ao abrir, o trilho mostra a próxima rodada
  const startRound = nextRound?.round ?? rounds[rounds.length - 1]?.round ?? null
  useEffect(() => {
    if (startRound != null) requestAnimationFrame(() => centerCard(railRef.current, startRound, false))
  }, [startRound, data])

  useEffect(() => {
    if (selected != null) centerCard(railRef.current, selected, true)
  }, [selected])

  /** Rodada anterior/seguinte entre as visíveis no filtro. */
  const step = (dir: 1 | -1) => {
    const visible = shownKey ? shownKey.split(',').map(Number) : []
    if (!visible.length) return
    if (selected == null) {
      setSelected(startRound != null && visible.includes(startRound) ? startRound : visible[0])
      return
    }
    const n = dir > 0 ? visible.find((k) => k > selected) : [...visible].reverse().find((k) => k < selected)
    if (n != null) setSelected(n)
  }
  const stepRef = useRef(step)
  useEffect(() => {
    stepRef.current = step
  })

  // ← → trocam de rodada; Esc volta ao globo
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"]') || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        stepRef.current(e.key === 'ArrowRight' ? 1 : -1)
      } else if (e.key === 'Escape') setChoice(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // roda do mouse (vertical) rola o trilho na horizontal
  useEffect(() => {
    const rail = railRef.current
    if (!rail) return
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        rail.scrollLeft += e.deltaY
        e.preventDefault()
      }
    }
    rail.addEventListener('wheel', onWheel, { passive: false })
    return () => rail.removeEventListener('wheel', onWheel)
  }, [data])

  if (!hasSeason) return <p className="notice">{t(`Temporada ${year} não exportada.`, `Season ${year} not exported.`)}</p>
  if (error) return <p className="notice error">{error}</p>
  if (!data) return <p className="notice">{t('Carregando…', 'Loading…')}</p>

  const [calendar, standings, outlines, circuits] = data
  const results = new Map((standings?.rounds ?? []).map((r) => [r.round, r]))
  const doneCount = rounds.filter((r) => isDone(r, now)).length
  const next = nextSession(rounds, now)
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ')
  const left = rounds.length - doneCount
  const current = rounds.find((r) => r.round === selected) ?? null
  const visible = shown.map((r) => r.round)
  const ref = selected ?? startRound ?? 0
  const mapRounds: SeasonMapRound[] = rounds
    .filter((r) => r.lat != null && r.lon != null)
    .map((r) => ({
      round: r.round,
      name: shortName(r.eventName),
      lon: r.lon!,
      lat: r.lat!,
      state: isDone(r, now) ? 'done' : r === nextRound ? 'next' : 'future',
      color: results.get(r.round)?.podium[0]?.teamColor ?? null,
    }))

  return (
    <section className="calendar-page">
      <div className="cal-stage">
        <Suspense fallback={null}>
          <SeasonMap
            key={year}
            rounds={mapRounds}
            circuits={circuits}
            selected={selected}
            onSelect={setSelected}
            overlayTop={topRef}
            overlayBottom={bottomRef}
          />
        </Suspense>

        <div className="cal-stage-top" ref={topRef}>
          <div className="hero-title">
            <span className="kicker">
              <span className="muted">
                {t('Temporada', 'Season')} {year} ·{' '}
              </span>
              {t(
                `${rounds.length} rodadas · ${rounds.filter((r) => r.sprint).length} com sprint`,
                `${rounds.length} rounds · ${rounds.filter((r) => r.sprint).length} with a sprint`,
              )}
            </span>
            <h1>
              {left === 0
                ? t('Temporada encerrada', 'Season over')
                : left === 1
                  ? t('Falta 1 corrida', '1 race to go')
                  : t(`Faltam ${left} corridas`, `${left} races to go`)}
            </h1>
            <p>{t(`Horários no seu fuso (${tz}).`, `Times in your time zone (${tz}).`)}</p>
          </div>
          <div className="cal-tools">
            <div className="cal-tools-row">
              {selected != null && (
                <button type="button" className="map-btn" onClick={() => setSelected(null)}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" />
                  </svg>
                  {t('Ver a temporada', 'Show the season')}
                </button>
              )}
              <div className="seg" role="group" aria-label={t('Filtrar rodadas', 'Filter rounds')}>
                {(
                  [
                    ['all', t('Todas', 'All')],
                    ['done', t('Disputadas', 'Completed')],
                    ['future', t('A disputar', 'Upcoming')],
                  ] as const
                ).map(([value, label]) => (
                  <button key={value} className={filter === value ? 'active' : undefined} onClick={() => setFilter(value)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="cal-legend" aria-hidden="true">
              <span>
                <i className="lg-done" />
                {t('cor da equipe vencedora', 'winning team colour')}
              </span>
              <span>
                <i className="lg-next" />
                {t('próxima', 'next')}
              </span>
              <span>
                <i className="lg-future" />
                {t('a disputar', 'upcoming')}
              </span>
            </div>
          </div>
        </div>

        <div className="cal-stage-bottom" ref={bottomRef}>
          <div className="cal-nav">
            <button type="button" aria-label={t('Rodada anterior', 'Previous round')} disabled={selected != null && !visible.some((n) => n < ref)} onClick={() => step(-1)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <button type="button" aria-label={t('Próxima rodada', 'Next round')} disabled={selected != null && !visible.some((n) => n > ref)} onClick={() => step(1)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
            <span className="cal-where" aria-live="polite">
              {current && (
                <>
                  <b>{current.circuitName}</b> · {current.locality}, {current.country}
                </>
              )}
            </span>
          </div>
          <ol className="round-rail" ref={railRef} aria-label={t('Rodadas da temporada', 'Season rounds')}>
            {shown.map((r) => (
              <RoundCard
                key={r.round}
                r={r}
                done={isDone(r, now)}
                isNext={r === nextRound}
                selected={r.round === selected}
                onSelect={setSelected}
                result={results.get(r.round) ?? null}
                outlines={outlines}
                sessions={index.sessions.filter((s) => s.year === year && s.round === r.round)}
              />
            ))}
            {shown.length === 0 && <li className="rail-empty muted">{t('Nenhuma rodada neste filtro.', 'No rounds match this filter.')}</li>}
          </ol>
        </div>
      </div>

      <div className="calendar-body">
        <div className="hero-stats cal-stats">
          <div className="stat">
            <span className="stat-label">{t('Temporada', 'Season')}</span>
            <span className="stat-value">
              {doneCount}/{rounds.length}
            </span>
            <span className="season-progress" aria-hidden="true">
              <span style={{ width: `${(doneCount / Math.max(1, rounds.length)) * 100}%` }} />
            </span>
            <span className="stat-sub">{t('corridas disputadas', 'races completed')}</span>
          </div>
          {next && (
            <div className="stat">
              <span className="stat-label">{t('Próxima sessão', 'Next session')}</span>
              <span className="stat-value">{sessionLabel(next.session.code)}</span>
              <span className="stat-sub">
                {next.round.locality} · {dateTime(sessionDate(next.session.start)!)}
              </span>
            </div>
          )}
        </div>

        <div className="dash">
          <Timeline rounds={rounds} results={results} now={now} nextRound={nextRound} />
          {nextRound && <NextRoundCard round={nextRound} next={next} now={now} tz={tz} />}
        </div>

        <p className="foot">
          {t('Dados', 'Data')}: Jolpica-F1 · {t('gerado em', 'generated on')} {new Date(calendar.generatedAt).toLocaleString(locale())} ·{' '}
          {t('Traçados', 'Layouts')}:{' '}
          <a href="https://github.com/bacinger/f1-circuits" target="_blank" rel="noreferrer">
            f1-circuits
          </a>{' '}
          (MIT) · {t('Mapa', 'Map')}:{' '}
          <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
            OpenFreeMap
          </a>
          ,{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap
          </a>
        </p>
      </div>
    </section>
  )
}

// ---------- Linha do tempo ----------

function Timeline({
  rounds,
  results,
  now,
  nextRound,
}: {
  rounds: Calendar['rounds']
  results: Map<number, RoundResult>
  now: Date
  nextRound: CalendarRound | null
}) {
  const scale = timelineScale(rounds)
  if (!scale) return null
  const today = scale.pct(now.getTime())
  return (
    <Card title={t('Linha do tempo', 'Timeline')} span={12} aside={t('cor = equipe do vencedor', 'colour = winner’s team')}>
      <div className="timeline-strip" role="list" aria-label={t('Corridas da temporada', 'Season races')}>
        <span className="ts-line" />
        <span className="ts-done" style={{ width: `${today}%` }} />
        {scale.months.map((m) => (
          <span key={m.start} aria-hidden="true">
            <span className="ts-tick" style={{ left: `${scale.pct(m.start)}%` }} />
            <span className="ts-month" style={{ left: `${scale.pct(m.mid)}%` }}>
              {m.label}
            </span>
          </span>
        ))}
        {today > 0 && today < 100 && (
          <span className="ts-today" style={{ left: `${today}%` }}>
            <span>{t('hoje', 'today')}</span>
          </span>
        )}
        {rounds.map((r, i) => {
          const race = raceDate(r)
          if (!race) return null
          const x = scale.pct(race.getTime())
          const winner = isDone(r, now) ? (results.get(r.round)?.podium[0] ?? null) : null
          const color = winner?.teamColor ?? undefined
          const state = winner ? 'done' : r === nextRound ? 'next' : isDone(r, now) ? 'done' : 'future'
          return (
            <span key={r.round} role="listitem" title={`R${r.round} ${r.eventName}${winner ? ` · ${winner.driver}` : ''}`}>
              <span className={`ts-dot ${state}`} style={{ left: `${x}%`, background: state === 'done' ? color : undefined }} />
              <span className="ts-label" style={{ left: `${x}%`, top: i % 2 ? 26 : 12, color }}>
                {winner ? winner.driver : `R${r.round}`}
              </span>
            </span>
          )
        })}
      </div>
    </Card>
  )
}

// ---------- Próxima rodada ----------

function NextRoundCard({
  round,
  next,
  now,
  tz,
}: {
  round: CalendarRound
  next: ReturnType<typeof nextSession>
  now: Date
  tz: string
}) {
  const target = next?.round === round ? next.session : null
  const left = target ? countdown(sessionDate(target.start)!, now) : null
  return (
    <section className="card span-12 next-round-card">
      <div>
        <span className="badge accent">
          {t('Próxima', 'Next')} · R{round.round}
        </span>{' '}{round.sprint && <span className="badge sprint">Sprint</span>}
        <h2 className="next-round-name">{round.eventName}</h2>
        <p className="muted">
          {round.circuitName} · {round.locality}, {round.country}
        </p>
        {target && left && (
          <>
            <p className="muted countdown-label">
              {t(`${sessionLabel(target.code)} começa em`, `${sessionLabel(target.code)} starts in`)}
            </p>
            <div className="countdown">
              <div>
                <b>{left.days}</b>
                <small>{t('dias', 'days')}</small>
              </div>
              <div>
                <b>{left.hours}</b>
                <small>{t('horas', 'hours')}</small>
              </div>
              <div>
                <b>{left.minutes}</b>
                <small>min</small>
              </div>
            </div>
          </>
        )}
      </div>
      <div>
        <header className="card-head">
          <h2>{t('Programação', 'Schedule')}</h2>
          <div className="card-aside">{t(`horários em ${tz}`, `times in ${tz}`)}</div>
        </header>
        <div className="weekend-days">
          {sessionsByDay(round.sessions).map((d) => (
            <div key={d.day} className="weekend-day">
              <h3>{d.day}</h3>
              {d.sessions.map((s) => {
                const start = sessionDate(s.start)
                return (
                  <div key={s.code} className={`weekend-session ${s.code === 'R' ? 'race' : ''} ${s === target ? 'upcoming' : ''}`}>
                    <span>{sessionLabel(s.code)}</span>
                    <time dateTime={s.start ?? undefined}>{start ? time(start) : t('A definir', 'TBC')}</time>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ---------- Rodadas ----------

function RoundCard({
  r,
  done,
  isNext,
  selected,
  onSelect,
  result,
  outlines,
  sessions,
}: {
  r: CalendarRound
  done: boolean
  isNext: boolean
  selected: boolean
  onSelect: (round: number) => void
  result: RoundResult | null
  outlines: Outlines | null
  sessions: DataIndex['sessions']
}) {
  const outline = outlines?.outlines[String(r.round)]
  const size = outlines?.size ?? 1000
  const race = raceDate(r)
  const links = (['R', 'S', 'Q'] as const)
    .map((code) => sessions.find((s) => s.session === code))
    .filter((s): s is DataIndex['sessions'][number] => s != null)
  return (
    <li
      className={`round-card ${done ? 'done' : 'future'} ${isNext ? 'next' : ''} ${selected ? 'sel' : ''}`}
      data-round={r.round}
      tabIndex={0}
      aria-current={selected ? 'true' : undefined}
      aria-label={t(`${shortName(r.eventName)}: ver no mapa`, `${shortName(r.eventName)}: show on the map`)}
      onClick={(e: MouseEvent) => {
        // os links seguem para a sessão, como antes
        if (!(e.target as HTMLElement).closest('a')) onSelect(r.round)
      }}
      onKeyDown={(e: KeyboardEvent) => {
        if ((e.key === 'Enter' || e.key === ' ') && !(e.target as HTMLElement).closest('a')) {
          e.preventDefault()
          onSelect(r.round)
        }
      }}
    >
      <div className="rc-head">
        <span className="rc-num">R{r.round}</span>
        <span>{weekendRange(r)}</span>
        {r.sprint && <span className="badge sprint">Sprint</span>}
        {isNext && <span className="badge accent">{t('Próxima', 'Next')}</span>}
      </div>
      {outline ? (
        <svg className="rc-track" viewBox={`${-size * 0.04} ${-size * 0.04} ${size * 1.08} ${size * 1.08}`} aria-hidden="true">
          <polygon points={outline.map((p) => p.join(',')).join(' ')} strokeWidth={size * 0.032} />
        </svg>
      ) : (
        <span className="rc-track empty" aria-hidden="true" />
      )}
      <h3 className="rc-name" title={r.eventName}>
        {shortName(r.eventName)}
      </h3>
      <p className="rc-place">
        {r.locality}, {r.country}
      </p>
      <div className="rc-foot">
        {done && result && result.podium.length > 0 ? (
          <>
            <div className="rc-podium" aria-label={t('Pódio', 'Podium')}>
              {result.podium.map((p, i) => (
                <span key={p.driver}>
                  <i style={{ background: p.teamColor ?? 'var(--muted)' }} />
                  <em>{i + 1}</em>
                  {p.driver}
                </span>
              ))}
            </div>
            <div className="rc-meta">
              <span>{result.pole && <>Pole <b>{result.pole.driver}</b></>}</span>
              {links.length > 0 && (
                <span className="rc-links">
                  {links.map((s) => (
                    <a key={s.path} href={routeHref({ view: 'session', path: s.path })}>
                      {sessionLabel(s.session)} →
                    </a>
                  ))}
                </span>
              )}
            </div>
          </>
        ) : race ? (
          <p className="rc-when">
            {t('Corrida', 'Race')} <b>{dateTime(race)}</b>
          </p>
        ) : (
          <p className="rc-when muted">{t('Data a definir', 'Date TBC')}</p>
        )}
      </div>
    </li>
  )
}
