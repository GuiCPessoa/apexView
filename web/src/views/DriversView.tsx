import { useEffect, useMemo, useState } from 'react'
import { DriverCutout } from '../components/DriverPhoto'
import { loadDrivers } from '../lib/data'
import { DRIVER_SORTS, careerRates, flag, listDrivers, type DriverSort } from '../lib/drivers'
import { routeHref, useAsync } from '../lib/route'
import type { DataIndex, DriverCareer, DriverMark, DriversFile } from '../types/data'
import { countryName, locale, t } from '../lib/i18n'

const go = (driver: string | null) => (window.location.hash = routeHref({ view: 'drivers', driver }))
const fmt = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 1 })
const fmt1 = (n: number) => n.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/**
 * Pilotos: um cartão por piloto do grid e, ao clicar, a carreira inteira (Jolpica-F1).
 * Cada piloto aparece com a sigla e o número na cor da equipe e a foto oficial (fornecida à mão,
 * em web/public/drivers/; quem não tem foto fica só com a sigla), com um link para a página oficial.
 */
export default function DriversView({ index, driver }: { index: DataIndex; driver: string | null }) {
  const year = index.seasons.length ? index.seasons[index.seasons.length - 1].year : null
  const { data, error } = useAsync(year ? () => loadDrivers(year) : null, [year])
  if (error) return <p className="notice error">{error}</p>
  if (!year || data === null) {
    return year && data === null ? (
      <p className="notice">
        {t('Carreiras ainda não exportadas. Rode', 'Careers not exported yet. Run')} <code>python export_drivers.py {year}</code>{' '}
        {t('em', 'in')} <code>pipeline/</code>.
      </p>
    ) : (
      <p className="notice">{t('Carregando…', 'Loading…')}</p>
    )
  }
  return <Drivers file={data} driver={driver} />
}

function Drivers({ file, driver }: { file: DriversFile; driver: string | null }) {
  const [sort, setSort] = useState<DriverSort>('championship')
  const [query, setQuery] = useState('')
  const shown = useMemo(() => listDrivers(file.drivers, sort, query), [file.drivers, sort, query])
  const open = file.drivers.find((d) => d.id === driver)
  const teams = new Set(file.drivers.map((d) => d.team)).size

  return (
    <section className="drivers">
      <div className="dr-hero">
        <div>
          <div className="kicker">{t(`Grid de ${file.year}`, `${file.year} grid`)}</div>
          <h1>{t('Pilotos', 'Drivers')}</h1>
          <p className="muted">
            {t(
              `${file.drivers.length} pilotos e ${teams} equipes. Toque num piloto para ver a carreira inteira.`,
              `${file.drivers.length} drivers and ${teams} teams. Tap a driver to see their whole career.`,
            )}
          </p>
        </div>
        <label className="gd-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            placeholder={t('Buscar piloto ou equipe', 'Search driver or team')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t('Buscar piloto', 'Search driver')}
          />
        </label>
      </div>
      <div className="gd-chips gd-chips-wrap" role="group" aria-label={t('Ordenar pilotos', 'Sort drivers')}>
        {DRIVER_SORTS.map((s) => (
          <button key={s.id} type="button" className={s.id === sort ? 'on' : undefined} aria-pressed={s.id === sort} onClick={() => setSort(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      <div className="dr-cards">
        {shown.map((d) => (
          <DriverCard key={d.id} d={d} year={file.year} />
        ))}
        {shown.length === 0 && <p className="muted">{t(`Nenhum piloto com “${query}”.`, `No driver matches “${query}”.`)}</p>}
      </div>
      <p className="foot">
        {t(
          `Dados: Jolpica-F1, todas as corridas de cada piloto · atualizado após a rodada ${file.afterRound}`,
          `Data: Jolpica-F1, every race of each driver · updated after round ${file.afterRound}`,
        )}{' '}
        · {new Date(file.generatedAt).toLocaleString(locale())}
      </p>
      {open && <Career d={open} afterRound={file.afterRound} year={file.year} />}
    </section>
  )
}

function DriverCard({ d, year }: { d: DriverCareer; year: number }) {
  return (
    <a className="dr-card" href={routeHref({ view: 'drivers', driver: d.id })} style={{ ['--c' as string]: d.teamColor }}>
      <span className="dr-bignum" aria-hidden="true">
        {d.number}
      </span>
      {d.code && <DriverCutout code={d.code} className="dr-photo" />}
      {d.titles.length > 0 && <span className="dr-trophy">{t(`${d.titles.length}× campeão`, `${d.titles.length}× champion`)}</span>}
      <div className="dr-top">
        <span className="dr-av">{d.code}</span>
        <div>
          <div className="dr-first">{d.givenName}</div>
          <div className="dr-last">{d.familyName}</div>
          <div className="dr-team">
            {flag(d.countryCode)} {d.team}
          </div>
        </div>
      </div>
      <div className="dr-nums">
        <div>
          <span className="lbl">{t('Títulos', 'Titles')}</span>
          <b className={d.titles.length ? 'gold' : undefined}>{d.titles.length}</b>
        </div>
        <div>
          <span className="lbl">{t('Vitórias', 'Wins')}</span>
          <b>{d.wins}</b>
        </div>
        <div>
          <span className="lbl">{t('Pódios', 'Podiums')}</span>
          <b>{d.podiums}</b>
        </div>
        <div>
          <span className="lbl">Poles</span>
          <b>{d.poles}</b>
        </div>
      </div>
      <div className="dr-now">
        <span>
          {year}: <b>P{d.position ?? '—'}</b> · {fmt(d.points ?? 0)} pts
        </span>
        <span>{d.starts} largadas</span>
      </div>
    </a>
  )
}

function Career({ d, afterRound, year }: { d: DriverCareer; afterRound: number; year: number }) {
  // trava a rolagem da página e fecha com Esc
  useEffect(() => {
    document.documentElement.classList.add('tm-lock')
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && go(null)
    window.addEventListener('keydown', onKey)
    return () => {
      document.documentElement.classList.remove('tm-lock')
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  const rates = careerRates(d)
  const span = d.teams.reduce((s, t) => s + t.to - t.from + 1, 0)
  const mark = (m: DriverMark | null, team = false) => (m ? `${m.name} ${m.season}${team ? ` · ${m.team}` : ''}` : '—')

  return (
    <>
      <div className="tm-back" onClick={() => go(null)} />
      <div className="dr-modal" role="dialog" aria-modal="true" aria-label={t(`Carreira de ${d.givenName} ${d.familyName}`, `${d.givenName} ${d.familyName}’s career`)} style={{ ['--c' as string]: d.teamColor }}>
        <button type="button" className="dr-x" onClick={() => go(null)} aria-label={t('Fechar', 'Close')}>
          ×
        </button>
        <header className="dr-head">
          <span className="dr-bignum" aria-hidden="true">
            {d.number}
          </span>
          {d.code && <DriverCutout code={d.code} className="dr-head-photo" />}
          <span className="dr-av">{d.code}</span>
          <div className="dr-id">
            <div className="dr-first">{d.givenName}</div>
            <h2>{d.familyName}</h2>
            <div className="dr-meta">
              <span>
                {flag(d.countryCode)} {countryName(d.countryCode, d.country)}
              </span>
              <span>{t(`${d.age} anos`, `${d.age} years old`)}</span>
              <span>
                #{d.number ?? '—'} · {d.team}
              </span>
              <span>
                {year}: P{d.position ?? '—'}, {fmt(d.points ?? 0)} pts
              </span>
            </div>
            {d.titles.length > 0 && (
              <div className="dr-titles">
                {d.titles.map((y) => (
                  <span key={y}>
                    🏆 {y}
                    {y === year ? t(' (garantido)', ' (clinched)') : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="dr-links">
            <a href={d.links.f1} target="_blank" rel="noopener noreferrer">
              {t('Página oficial na F1 ↗', 'Official F1 page ↗')}
            </a>
            {d.links.wikipedia && (
              <a href={d.links.wikipedia} target="_blank" rel="noopener noreferrer">
                {t('Wikipédia ↗', 'Wikipedia ↗')}
              </a>
            )}
          </div>
        </header>
        <div className="dr-body">
          <div className="dr-tiles">
            <Tile label={t('Títulos', 'Titles')} value={d.titles.length} gold={d.titles.length > 0} />
            <Tile label={t('Largadas', 'Starts')} value={d.starts} />
            <Tile label={t('Vitórias', 'Wins')} value={d.wins} />
            <Tile label={t('Pódios', 'Podiums')} value={d.podiums} />
            <Tile label="Poles" value={d.poles} />
            <Tile label={t('Voltas + rápidas', 'Fastest laps')} value={d.fastestLaps} />
            <Tile label={t('Pontos', 'Points')} value={fmt(d.careerPoints)} />
            <Tile label={t('Abandonos', 'Retirements')} value={d.dnf} />
          </div>
          <div className="dr-rates">
            <Rate label={t('Vitórias por largada', 'Wins per start')} value={rates.winRate} text={`${fmt1(rates.winRate)}%`} />
            <Rate label={t('Pódios por largada', 'Podiums per start')} value={rates.podiumRate} text={`${fmt1(rates.podiumRate)}%`} />
            <Rate label={t('Pontos por corrida', 'Points per race')} value={(rates.pointsPerStart / 25) * 100} text={fmt1(rates.pointsPerStart)} />
          </div>
          <div className="dr-two">
            <div className="dr-panel">
              <h3>
                {t('Posição no campeonato', 'Championship position')}
                <small>
                  {d.seasons.length} {d.seasons.length === 1 ? t('temporada', 'season') : t('temporadas', 'seasons')}
                </small>
              </h3>
              <ChampionshipChart d={d} />
              <div className="dr-teambar">
                {d.teams.map((t) => (
                  <span key={`${t.team}${t.from}`} style={{ flex: t.to - t.from + 1, background: t.color }} title={`${t.team} ${t.from}–${t.to}`}>
                    {(t.to - t.from + 1) / span > 0.12 ? t.team : ''}
                  </span>
                ))}
              </div>
              <div className="dr-teamkey">
                {d.teams.map((t) => (
                  <span key={`${t.team}${t.from}`}>
                    <i style={{ background: t.color }} />
                    {t.team} {t.from === t.to ? t.from : `${t.from}–${String(t.to).slice(2)}`}
                  </span>
                ))}
              </div>
            </div>
            <div className="dr-panel">
              <h3>{t('Marcos', 'Milestones')}</h3>
              <ul className="dr-miles">
                <li>
                  <span>{t('Estreia', 'Debut')}</span>
                  <span>{mark(d.debut, true)}</span>
                </li>
                <li>
                  <span>{t('Primeiro pódio', 'First podium')}</span>
                  <span>{mark(d.firstPodium)}</span>
                </li>
                <li>
                  <span>{t('Primeira vitória', 'First win')}</span>
                  <span>{d.firstWin ? mark(d.firstWin, true) : t('ainda não venceu', 'no wins yet')}</span>
                </li>
                <li>
                  <span>{t('Última vitória', 'Latest win')}</span>
                  <span>{mark(d.lastWin)}</span>
                </li>
                <li>
                  <span>{t('Melhor resultado', 'Best finish')}</span>
                  <span>
                    {d.bestFinish
                      ? `P${d.bestFinish}${d.bestFinishCount > 1 ? ` (${t(`${d.bestFinishCount} vezes`, `${d.bestFinishCount} times`)})` : ''}`
                      : '—'}
                  </span>
                </li>
                <li>
                  <span>{t('Melhor no campeonato', 'Best championship finish')}</span>
                  <span>
                    {d.bestChampionship ? `P${d.bestChampionship}` : '—'}
                    {d.titles.length > 0 && ` · ${d.titles.length} ${d.titles.length === 1 ? t('título', 'title') : t('títulos', 'titles')}`}
                  </span>
                </li>
              </ul>
            </div>
          </div>
          <div className="dr-panel">
            <h3>{t('Temporada a temporada', 'Season by season')}</h3>
            <div className="table-wrap">
              <table className="dr-seasons">
                <thead>
                  <tr>
                    <th>{t('Ano', 'Year')}</th>
                    <th>{t('Equipe', 'Team')}</th>
                    <th>Pos.</th>
                    <th>{t('Pontos', 'Points')}</th>
                    <th>{t('Vitórias', 'Wins')}</th>
                    <th className="hide-sm">{t('Pódios', 'Podiums')}</th>
                    <th className="hide-sm">Poles</th>
                    <th className="hide-sm">{t('Corridas', 'Races')}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...d.seasons].reverse().map((s) => (
                    <tr key={s.year} className={s.position === 1 ? 'champ' : undefined}>
                      <td>{s.year}</td>
                      <td>
                        <span className="dr-teamcell">
                          <i style={{ background: s.color }} />
                          {s.teams.join(' / ')}
                        </span>
                      </td>
                      <td className={s.position === 1 ? 'pos1' : undefined}>{s.position ? (s.position === 1 ? '🏆 1' : s.position) : '—'}</td>
                      <td>{fmt(s.points)}</td>
                      <td>{s.wins}</td>
                      <td className="hide-sm">{s.podiums}</td>
                      <td className="hide-sm">{s.poles}</td>
                      <td className="hide-sm">{s.races}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {d.seasons.some((s) => s.year === year) && (
              <p className="foot">
                {t(`${year} em andamento: após a rodada ${afterRound}.`, `${year} in progress: after round ${afterRound}.`)}
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

function Tile({ label, value, gold = false }: { label: string; value: number | string; gold?: boolean }) {
  return (
    <div className="dr-tile">
      <span className="lbl">{label}</span>
      <b className={gold ? 'gold' : undefined}>{value}</b>
    </div>
  )
}

function Rate({ label, value, text }: { label: string; value: number; text: string }) {
  return (
    <div className="dr-rate">
      {label}
      <b>{text}</b>
      <div className="dr-ratebar">
        <i style={{ width: `${Math.min(100, value)}%` }} />
      </div>
    </div>
  )
}

/** Posição no campeonato a cada ano: quanto mais alta a barra, melhor; dourada nos títulos. */
function ChampionshipChart({ d }: { d: DriverCareer }) {
  const rows = d.seasons
  const W = 560
  const H = 190
  const L = 28
  const B = 22
  const T = 10
  const MAX = 20
  const step = (W - L) / Math.max(1, rows.length)
  const bw = Math.min(34, step - 4)
  const Y = (p: number) => T + ((Math.min(p, MAX) - 1) / (MAX - 1)) * (H - T - B)
  return (
    <svg className="dr-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('Posição no campeonato por temporada', 'Championship position by season')}>
      {[1, 5, 10, 15, 20].map((p) => (
        <g key={p}>
          <line x1={L} x2={W} y1={Y(p)} y2={Y(p)} stroke="var(--border)" />
          <text x={L - 6} y={Y(p) + 4} fill="var(--muted)" fontSize="10" textAnchor="end">
            P{p}
          </text>
        </g>
      ))}
      {rows.map((s, i) => {
        const x = L + 4 + i * step
        const top = Y(s.position ?? MAX)
        const title = s.position === 1
        return (
          <g key={s.year}>
            <rect x={x} y={top} width={bw} height={Math.max(3, H - B - top)} rx="3" fill={title ? '#f5c84c' : s.color} opacity={s.position ? 1 : 0.35}>
              <title>{`${s.year}: ${s.position ? `P${s.position}` : t('sem posição', 'no position')} · ${s.teams.join(', ')}`}</title>
            </rect>
            <text x={x + bw / 2} y={top - 4} fill={title ? '#f5c84c' : 'var(--text)'} fontSize="10" fontWeight="700" textAnchor="middle">
              {s.position ?? '—'}
            </text>
            {(rows.length <= 14 || i % 2 === 0 || i === rows.length - 1) && (
              <text x={x + bw / 2} y={H - 6} fill="var(--muted)" fontSize="10" textAnchor="middle">
                {String(s.year).slice(2)}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
