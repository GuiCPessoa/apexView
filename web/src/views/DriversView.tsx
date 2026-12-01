import { useEffect, useMemo, useState } from 'react'
import { DriverCutout } from '../components/DriverPhoto'
import { loadDrivers } from '../lib/data'
import { DRIVER_SORTS, careerRates, flag, listDrivers, type DriverSort } from '../lib/drivers'
import { routeHref, useAsync } from '../lib/route'
import type { DataIndex, DriverCareer, DriverMark, DriversFile } from '../types/data'

const go = (driver: string | null) => (window.location.hash = routeHref({ view: 'drivers', driver }))
const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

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
        Carreiras ainda não exportadas. Rode <code>python export_drivers.py {year}</code> em <code>pipeline/</code>.
      </p>
    ) : (
      <p className="notice">Carregando…</p>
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
          <div className="kicker">Grid de {file.year}</div>
          <h1>Pilotos</h1>
          <p className="muted">
            {file.drivers.length} pilotos e {teams} equipes. Toque num piloto para ver a carreira inteira.
          </p>
        </div>
        <label className="gd-search">
          <span aria-hidden="true">⌕</span>
          <input type="search" placeholder="Buscar piloto ou equipe" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar piloto" />
        </label>
      </div>
      <div className="gd-chips" role="group" aria-label="Ordenar pilotos">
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
        {shown.length === 0 && <p className="muted">Nenhum piloto com “{query}”.</p>}
      </div>
      <p className="foot">
        Dados: Jolpica-F1, todas as corridas de cada piloto · atualizado após a rodada {file.afterRound} ·{' '}
        {new Date(file.generatedAt).toLocaleString('pt-BR')}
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
      {d.titles.length > 0 && <span className="dr-trophy">{d.titles.length}× campeão</span>}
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
          <span className="lbl">Títulos</span>
          <b className={d.titles.length ? 'gold' : undefined}>{d.titles.length}</b>
        </div>
        <div>
          <span className="lbl">Vitórias</span>
          <b>{d.wins}</b>
        </div>
        <div>
          <span className="lbl">Pódios</span>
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
      <div className="dr-modal" role="dialog" aria-modal="true" aria-label={`Carreira de ${d.givenName} ${d.familyName}`} style={{ ['--c' as string]: d.teamColor }}>
        <button type="button" className="dr-x" onClick={() => go(null)} aria-label="Fechar">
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
                {flag(d.countryCode)} {d.country}
              </span>
              <span>{d.age} anos</span>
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
                    {y === year ? ' (garantido)' : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="dr-links">
            <a href={d.links.f1} target="_blank" rel="noopener noreferrer">
              Página oficial na F1 ↗
            </a>
            {d.links.wikipedia && (
              <a href={d.links.wikipedia} target="_blank" rel="noopener noreferrer">
                Wikipédia ↗
              </a>
            )}
          </div>
        </header>
        <div className="dr-body">
          <div className="dr-tiles">
            <Tile label="Títulos" value={d.titles.length} gold={d.titles.length > 0} />
            <Tile label="Largadas" value={d.starts} />
            <Tile label="Vitórias" value={d.wins} />
            <Tile label="Pódios" value={d.podiums} />
            <Tile label="Poles" value={d.poles} />
            <Tile label="Voltas + rápidas" value={d.fastestLaps} />
            <Tile label="Pontos" value={fmt(d.careerPoints)} />
            <Tile label="Abandonos" value={d.dnf} />
          </div>
          <div className="dr-rates">
            <Rate label="Vitórias por largada" value={rates.winRate} text={`${rates.winRate.toFixed(1).replace('.', ',')}%`} />
            <Rate label="Pódios por largada" value={rates.podiumRate} text={`${rates.podiumRate.toFixed(1).replace('.', ',')}%`} />
            <Rate label="Pontos por corrida" value={(rates.pointsPerStart / 25) * 100} text={rates.pointsPerStart.toFixed(1).replace('.', ',')} />
          </div>
          <div className="dr-two">
            <div className="dr-panel">
              <h3>
                Posição no campeonato
                <small>
                  {d.seasons.length} {d.seasons.length === 1 ? 'temporada' : 'temporadas'}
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
              <h3>Marcos</h3>
              <ul className="dr-miles">
                <li>
                  <span>Estreia</span>
                  <span>{mark(d.debut, true)}</span>
                </li>
                <li>
                  <span>Primeiro pódio</span>
                  <span>{mark(d.firstPodium)}</span>
                </li>
                <li>
                  <span>Primeira vitória</span>
                  <span>{d.firstWin ? mark(d.firstWin, true) : 'ainda não venceu'}</span>
                </li>
                <li>
                  <span>Última vitória</span>
                  <span>{mark(d.lastWin)}</span>
                </li>
                <li>
                  <span>Melhor resultado</span>
                  <span>{d.bestFinish ? `P${d.bestFinish}${d.bestFinishCount > 1 ? ` (${d.bestFinishCount} vezes)` : ''}` : '—'}</span>
                </li>
                <li>
                  <span>Melhor no campeonato</span>
                  <span>
                    {d.bestChampionship ? `P${d.bestChampionship}` : '—'}
                    {d.titles.length > 0 && ` · ${d.titles.length} ${d.titles.length === 1 ? 'título' : 'títulos'}`}
                  </span>
                </li>
              </ul>
            </div>
          </div>
          <div className="dr-panel">
            <h3>Temporada a temporada</h3>
            <div className="table-wrap">
              <table className="dr-seasons">
                <thead>
                  <tr>
                    <th>Ano</th>
                    <th>Equipe</th>
                    <th>Pos.</th>
                    <th>Pontos</th>
                    <th>Vitórias</th>
                    <th className="hide-sm">Pódios</th>
                    <th className="hide-sm">Poles</th>
                    <th className="hide-sm">Corridas</th>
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
                {year} em andamento: após a rodada {afterRound}.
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
    <svg className="dr-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Posição no campeonato por temporada">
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
              <title>{`${s.year}: ${s.position ? `P${s.position}` : 'sem posição'} · ${s.teams.join(', ')}`}</title>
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
