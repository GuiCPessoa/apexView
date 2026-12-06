import { useMemo, useState } from 'react'
import { BCard, Face, Helmet, LoginCard, TeamLogo } from '../components/BolaoParts'
import type { SignedUser } from '../lib/auth'
import {
  CHAMP_POINTS,
  MAX_PER_RACE,
  TIERS,
  fmtNum,
  fmtWhen,
  gridMap,
  nextTier,
  normalizePick,
  scorePick,
  shortName,
  slotPoints,
  specials,
  tierName,
  tierOf,
  type Career,
  type ChampPick,
  type Race,
  type SeasonTable,
} from '../lib/bolao'
import { errorCode, getChamp, getPick, getRound, getSeason, saveChamp, useLoad } from '../lib/bolaoStore'
import { ord, t } from '../lib/i18n'

// ---------- resultados ----------

interface ResultsProps {
  scope: string
  table: SeasonTable | null | undefined
  races: Race[]
  user: SignedUser | null
  onLogin: () => void
}

export function ResultsPanel({ scope, table, races, user, onLogin }: ResultsProps) {
  const rounds = table?.rounds ?? []
  const [picked, setPicked] = useState<string | null>(null)
  const id = picked ?? rounds[rounds.length - 1]?.id ?? null
  const round = useLoad(id ? () => getRound(scope, id) : null, [scope, id])
  const myPick = useLoad(id && user ? () => getPick(id, user.uid) : null, [id, user?.uid])
  const race = races.find((r) => r.id === id)
  const byCode = useMemo(() => gridMap(race?.grid ?? []), [race])
  const teamOf = (k: string) => race?.teams.find((x) => x.key === k)

  if (table === undefined) return <p className="loading">{t('Carregando…', 'Loading…')}</p>
  if (!rounds.length || !id) return <p className="notice">{t('Os resultados aparecem depois da primeira corrida pontuada.', 'Results show up after the first scored race.')}</p>

  const r = round.data
  const me = user && r ? r.players[user.uid] : undefined
  const pick = myPick.data ? normalizePick(myPick.data) : null
  const scored = r && pick ? scorePick(pick, r.result, (k) => teamOf(k)?.name ?? k) : null
  const place = me && r ? Object.values(r.players).filter((p) => p.total > me.total).length + 1 : null
  const myRow = user ? table?.players.find((p) => p.uid === user.uid) : undefined
  const bars = rounds.slice(-12).map((x) => ({ id: x.id, round: x.round, v: myRow?.rounds[x.id] ?? 0 }))
  const top = Math.max(1, ...bars.map((b) => b.v))
  const color = (d: string) => byCode[d]?.color

  const crowdRows: { key: string; who: React.ReactNode; v: number; color: string }[] = []
  if (r) {
    for (const [d, v] of r.crowd.winner ?? [])
      crowdRows.push({
        key: `w${d}`,
        who: (
          <>
            <Face code={d} color={color(d)} />
            <span>
              {t('Vencedor', 'Winner')}: <b>{d}</b>
            </span>
          </>
        ),
        v,
        color: color(d) ?? '#8b8b97',
      })
    for (const [d, v] of r.crowd.pole ?? [])
      crowdRows.push({
        key: `p${d}`,
        who: (
          <>
            <Face code={d} color={color(d)} />
            <span>
              Pole: <b>{d}</b>
            </span>
          </>
        ),
        v,
        color: color(d) ?? '#8b8b97',
      })
    for (const [k, v] of r.crowd.team ?? []) {
      const team = teamOf(k)
      crowdRows.push({
        key: `t${k}`,
        who: (
          <>
            <span className="bl-tlogo sm" style={{ ['--c' as string]: team?.color ?? '#444' }}>
              {team && <TeamLogo team={team} />}
            </span>
            <span>
              {t('Melhor equipe', 'Top team')}: <b>{team?.name ?? k}</b>
            </span>
          </>
        ),
        v,
        color: team?.color ?? '#8b8b97',
      })
    }
    if (r.crowd.sc != null)
      crowdRows.push({
        key: 'sc',
        who: (
          <>
            <span className="bl-dot">🚨</span>
            <span>{t('Safety car: sim', 'Safety car: yes')}</span>
          </>
        ),
        v: r.crowd.sc,
        color: '#f5c400',
      })
    if (r.crowd.podium != null)
      crowdRows.push({
        key: 'podium',
        who: (
          <>
            <span className="bl-dot">🏆</span>
            <span>{t('Acertaram o pódio', 'Called the podium')}</span>
          </>
        ),
        v: r.crowd.podium,
        color: '#34d399',
      })
  }

  return (
    <div className="bl-grid">
      <BCard
        title={race ? `${shortName(race.name)} · ${pick ? t('seu palpite × resultado', 'your pick × result') : t('resultado', 'result')}` : t('Resultado', 'Result')}
        aside={
          <select value={id} onChange={(e) => setPicked(e.target.value)} aria-label={t('Rodada', 'Round')}>
            {[...rounds].reverse().map((x) => (
              <option key={x.id} value={x.id}>
                R{x.round} · {shortName(x.name)}
              </option>
            ))}
          </select>
        }
        span={7}
      >
        {round.data === undefined ? (
          <p className="loading">{t('Carregando…', 'Loading…')}</p>
        ) : !r ? (
          <p className="muted">{t('Essa rodada ainda não foi pontuada.', 'This round has not been scored yet.')}</p>
        ) : (
          <>
            <div className={`bl-cmp${pick ? '' : ' single'}`}>
              {pick && (
                <div>
                  <h3>{t('Seu palpite', 'Your pick')}</h3>
                  <ol>
                    {pick.top10.map((d, i) => {
                      const s = d ? slotPoints(d, i, r.result.top10) : { pts: 0, kind: 'miss' as const }
                      return (
                        <li key={i}>
                          <span className="bl-p">{ord(i + 1)}</span>
                          {d ? <Face code={d} color={color(d)} /> : <span />}
                          <span>
                            <b>{d ?? '—'}</b>
                          </span>
                          <span className={`bl-pt ${s.kind}`}>+{s.pts}</span>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              )}
              <div>
                <h3>{t('Resultado', 'Result')}</h3>
                <ol>
                  {r.result.top10.map((d, i) => {
                    const at = pick ? pick.top10.indexOf(d) : -2
                    const kind = at === i ? 'hit' : at >= 0 ? 'near' : 'miss'
                    return (
                      <li key={d}>
                        <span className="bl-p">{ord(i + 1)}</span>
                        <Face code={d} color={color(d)} />
                        <span>
                          <b>{d}</b>
                        </span>
                        {pick && <span className={`bl-pt ${kind}`}>{at === i ? '✓' : at >= 0 ? `${t('você', 'you')}: ${ord(at + 1)}` : t('fora', 'out')}</span>}
                      </li>
                    )
                  })}
                </ol>
              </div>
            </div>
            {pick && (
              <div className="bl-legend">
                <span>
                  <i style={{ background: 'var(--up)' }} />
                  {t('posição exata', 'exact position')}
                </span>
                <span>
                  <i style={{ background: '#f5c400' }} />
                  {t('entre os 10 (ou no pódio), outra posição', 'in the top 10 (or on the podium), other position')}
                </span>
                <span>
                  <i style={{ background: '#3a3a44' }} />
                  {t('errou', 'missed')}
                </span>
              </div>
            )}
          </>
        )}
      </BCard>
      <aside className="bl-s5 bl-stack">
        <BCard title={t('Seus pontos', 'Your points')} aside={t(`de ${r?.max ?? MAX_PER_RACE} possíveis`, `of ${r?.max ?? MAX_PER_RACE} possible`)}>
          {!user ? (
            <LoginCard onLogin={onLogin} title={t('Entre para ver seus pontos', 'Sign in to see your points')} text={t('Os pontos de cada jogador ficam na conta dele.', "Each player's points live in their account.")} />
          ) : r && !pick ? (
            <p className="muted">{t('Você não palpitou nesta rodada.', "You didn't pick this round.")}</p>
          ) : scored ? (
            <>
              <div className="bl-big-total">
                <b>{me?.total ?? scored.total}</b>
                <span>
                  pts{place ? ` · ${t(`${ord(place)} melhor da rodada`, `${ord(place)} best of the round`)}` : ''}
                </span>
              </div>
              <ul className="bl-tally">
                {scored.rows.map((x) => (
                  <li key={x.key}>
                    <span>
                      <b>{x.label}</b>
                      <br />
                      <span className="bl-why">{x.why}</span>
                    </span>
                    <span className={`bl-got${x.got ? '' : ' zero'}`}>+{x.got}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="loading">{t('Carregando…', 'Loading…')}</p>
          )}
        </BCard>
        <BCard title={t('Como a galera palpitou', 'How everyone picked')} aside={r ? t(`${r.count} palpites`, `${r.count} picks`) : undefined}>
          <div className="bl-crowd">
            {crowdRows.map((x) => (
              <div key={x.key} className="bl-crowd-row">
                <span className="bl-crowd-who">{x.who}</span>
                <span className="bl-bar">
                  <i style={{ width: `${x.v}%`, background: x.color }} />
                </span>
                <b>{x.v}%</b>
              </div>
            ))}
          </div>
        </BCard>
      </aside>
      {myRow && (
        <BCard title={t('Seus pontos por rodada', 'Your points by round')} aside={t(`últimas ${bars.length} rodadas`, `last ${bars.length} rounds`)} span={12}>
          <div className="bl-rounds-bars">
            {bars.map((b) => (
              <button key={b.id} type="button" className={b.id === id ? 'on' : undefined} onClick={() => setPicked(b.id)} title={t('Ver esta rodada', 'See this round')}>
                <em>{b.v}</em>
                <i style={{ height: `${(b.v / top) * 80}%` }} />
                <small>R{b.round}</small>
              </button>
            ))}
          </div>
        </BCard>
      )}
    </div>
  )
}

// ---------- campeões ----------

interface ChampsProps {
  scope: string | null
  now: number
  user: SignedUser | null
  onLogin: () => void
  toast: (msg: string) => void
}

export function ChampsPanel({ scope, now, user, onLogin, toast }: ChampsProps) {
  const season = useLoad(scope ? () => getSeason(scope) : null, [scope])
  const saved = useLoad(scope && user ? () => getChamp(scope, user.uid) : null, [scope, user?.uid])
  // escolha feita agora (antes de salvar) ou a que já estava salva
  const [edited, setMine] = useState<ChampPick | null>(null)
  const mine: ChampPick = edited ?? { driver: saved.data?.driver ?? null, team: saved.data?.team ?? null }

  if (!scope || season.data === undefined) return scope ? <p className="loading">{t('Carregando…', 'Loading…')}</p> : null
  const s = season.data
  if (!s) return <p className="notice">{t('Os palpites de campeão abrem na pré-temporada, junto com a 1ª corrida do ano.', "Champion picks open in pre-season, together with the year's first race.")}</p>

  const open = now < s.champLockAt
  const byCode = gridMap(s.grid)
  const team = (k: string | null) => (k ? s.teams.find((x) => x.key === k) : undefined)
  const year = s.year

  async function choose(next: ChampPick) {
    if (!user || !scope) return onLogin()
    const before = mine
    setMine(next)
    try {
      await saveChamp(scope, user.uid, next)
      toast(t('Palpite de campeões salvo.', 'Champion pick saved.'))
    } catch (e) {
      setMine(before)
      toast(errorCode(e) === 'permission-denied' ? t('Os palpites de campeão já fecharam.', 'Champion picks are locked.') : t('Não deu para salvar agora.', "Couldn't save right now."))
    }
  }

  const status = (hit: boolean | null) =>
    hit == null ? (
      <span className="bl-wait">{t('sai no fim da temporada', 'decided at season end')}</span>
    ) : hit ? (
      <span className="bl-ok">
        ✓ {t('acertou', 'correct')} · +{CHAMP_POINTS} pts
      </span>
    ) : (
      <span className="bl-wait">{t('não foi dessa vez', 'not this time')}</span>
    )
  const d = mine.driver ? byCode[mine.driver] : undefined
  const tm = team(mine.team)
  return (
    <div className="bl-grid">
      {!user && (
        <div className="bl-s12">
          <LoginCard onLogin={onLogin} />
        </div>
      )}
      <BCard
        title={s.test ? t(`Seus palpites de ${year} (teste)`, `Your ${year} picks (test)`) : t(`Seus palpites de ${year}`, `Your ${year} picks`)}
        aside={open ? `${t('fecha', 'locks')} ${fmtWhen(s.champLockAt)}` : t('fechados', 'locked')}
        span={12}
      >
        <div className="bl-recap">
          <div>
            {d ? <Face code={d.driver} color={d.color} size={46} /> : <span className="bl-logo-box">?</span>}
            <span>
              <span className="bl-lbl">{t('Pilotos', 'Drivers')}</span>
              <b>{d?.name ?? '—'}</b>
              {d && status(s.result ? s.result.driver === d.driver : null)}
            </span>
          </div>
          <div>
            <span className="bl-logo-box">{tm ? <TeamLogo team={tm} /> : '?'}</span>
            <span>
              <span className="bl-lbl">{t('Construtores', 'Constructors')}</span>
              <b>{tm?.name ?? '—'}</b>
              {tm && status(s.result ? s.result.team === tm.key : null)}
            </span>
          </div>
        </div>
      </BCard>
      {open && (
        <>
          <BCard title={t(`Campeão de pilotos ${year}`, `${year} drivers' champion`)} aside={t(`${CHAMP_POINTS} pts`, `${CHAMP_POINTS} pts`)} span={7} className={user ? '' : 'bl-off'}>
            <div className="bl-picks">
              {s.grid.map((g) => (
                <button key={g.driver} type="button" className={`bl-pick${mine.driver === g.driver ? ' on' : ''}`} aria-pressed={mine.driver === g.driver} onClick={() => choose({ ...mine, driver: g.driver })}>
                  <Face code={g.driver} color={g.color} size={32} />
                  <span>
                    {g.driver}
                    <small>{g.name}</small>
                  </span>
                </button>
              ))}
            </div>
          </BCard>
          <BCard title={t(`Campeã de construtores ${year}`, `${year} constructors' champion`)} aside={`${CHAMP_POINTS} pts`} span={5} className={user ? '' : 'bl-off'}>
            <div className="bl-picks">
              {s.teams.map((x) => (
                <button key={x.key} type="button" className={`bl-pick${mine.team === x.key ? ' on' : ''}`} aria-pressed={mine.team === x.key} onClick={() => choose({ ...mine, team: x.key })}>
                  <span className="bl-logo">
                    <TeamLogo team={x} />
                  </span>
                  <span>{x.name}</span>
                </button>
              ))}
            </div>
          </BCard>
        </>
      )}
      <p className="foot bl-s12">
        {t(
          'Dá para trocar até o fechamento; depois disso os palpites ficam travados e aparecem para todos. Cada campeão certo vale 50 pts no ranking da temporada.',
          'You can change them until the lock; after that, picks are frozen and visible to everyone. Each correct champion is worth 50 pts in the season ranking.',
        )}
      </p>
    </div>
  )
}

// ---------- carreira ----------

export function CareerPanel({ career, user, test, onLogin }: { career: Career | null | undefined; user: SignedUser | null; test: boolean; onLogin: () => void }) {
  if (user && career === undefined) return <p className="loading">{t('Carregando…', 'Loading…')}</p>
  const me = user ? career?.players[user.uid] : undefined
  const pts = me?.pts ?? 0
  const tier = tierOf(pts)
  const nx = nextTier(pts)
  const gps = me?.seasons.reduce((s, x) => s + x.gps, 0) ?? 0
  const perGp = gps ? pts / gps : 0
  const pct = nx ? ((pts - tier.min) / (nx.min - tier.min)) * 100 : 100
  const list = specials()

  return (
    <div className="bl-grid">
      {!user && (
        <div className="bl-s12">
          <LoginCard onLogin={onLogin} title={t('Entre para ter seu capacete', 'Sign in to earn your helmet')} />
        </div>
      )}
      {user && (
        <>
          <BCard title={t('Seu capacete', 'Your helmet')} aside={t('pela pontuação da conta', 'by account points')} span={7}>
            <div className="bl-cm" style={{ ['--tc' as string]: tier.color }}>
              <Helmet k={tier.key} size={128} title={tierName(tier)} />
              <div>
                <span className="bl-kick">{t('Nível atual', 'Current level')}</span>
                <h3 style={{ color: tier.color }}>{tierName(tier)}</h3>
                <div className="bl-cm-pts">
                  <b>{fmtNum(pts)}</b> {t('pts na conta', 'account pts')}
                </div>
                <div className="bl-lvl-bar">
                  <i style={{ width: `${pct.toFixed(1)}%` }} />
                </div>
                <div className="bl-lvl-ends">
                  <span>
                    {tierName(tier)} · {fmtNum(tier.min)}
                  </span>
                  <span>{nx ? `${tierName(nx)} · ${fmtNum(nx.min)}` : t('nível máximo', 'top level')}</span>
                </div>
                <p className="bl-hint">
                  {!nx
                    ? t('Você chegou ao topo.', 'You made it to the top.')
                    : perGp > 0
                      ? t(
                          `Faltam ${fmtNum(nx.min - pts)} pts para o ${tierName(nx)}. Na sua média (${Math.round(perGp)} por GP), umas ${Math.ceil((nx.min - pts) / perGp)} corridas.`,
                          `${fmtNum(nx.min - pts)} pts to ${tierName(nx)}. At your average (${Math.round(perGp)} per GP), about ${Math.ceil((nx.min - pts) / perGp)} races.`,
                        )
                      : t(`Faltam ${fmtNum(nx.min - pts)} pts para o ${tierName(nx)}.`, `${fmtNum(nx.min - pts)} pts to ${tierName(nx)}.`)}
                </p>
              </div>
            </div>
          </BCard>
          <BCard title={t('Temporadas', 'Seasons')} aside={t('somam na conta', 'add up')} span={5}>
            <ul className="bl-rules">
              {(me?.seasons ?? []).map((x) => (
                <li key={x.scope}>
                  <span>
                    {x.scope === 'teste' ? t('Rodadas de teste', 'Test rounds') : x.label}{' '}
                    <small className="muted">
                      · {x.of ? t(`${x.gps} de ${x.of} GPs`, `${x.gps} of ${x.of} GPs`) : `${x.gps} GPs`}
                    </small>
                  </span>
                  <span>{fmtNum(x.pts)}</span>
                </li>
              ))}
              {!me?.seasons.length && <li className="muted">{t('Seus pontos aparecem aqui depois da primeira corrida pontuada.', 'Your points show up here after the first scored race.')}</li>}
              <li className="total">
                <span>{t('Pontuação da conta', 'Account points')}</span>
                <span>{fmtNum(pts)}</span>
              </li>
            </ul>
          </BCard>
        </>
      )}
      <BCard title={t('Níveis', 'Levels')} aside={t('a pontuação da conta só sobe: o capacete nunca é perdido', 'account points only go up: you never lose a helmet')} span={12}>
        <div className="bl-ladder">
          {TIERS.map((x, i) => {
            const up = TIERS[i + 1]
            const state = !user ? 'lock' : x === tier ? 'now' : pts >= x.min ? 'done' : 'lock'
            return (
              <div key={x.key} className={`bl-rung ${state}`} style={{ ['--tc' as string]: x.color }}>
                <Helmet k={x.key} size={64} locked={state === 'lock'} title={tierName(x)} />
                <b>{tierName(x)}</b>
                <small>{up ? `${fmtNum(x.min)} – ${fmtNum(up.min - 1)}` : `${fmtNum(x.min)}+`}</small>
                {user && (
                  <span className="bl-st">
                    {state === 'done' ? t('✓ conquistado', '✓ earned') : state === 'now' ? t('você está aqui', 'you are here') : t(`faltam ${fmtNum(x.min - pts)}`, `${fmtNum(x.min - pts)} to go`)}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </BCard>
      <BCard title={t('Capacetes especiais', 'Special helmets')} aside={t('conquistas por feitos, valem para sempre', 'earned by feats, kept forever')} span={12}>
        <div className="bl-specials">
          {list.map((x) => {
            const have = me?.got[x.key] ?? 0
            const got = have >= x.goal
            return (
              <div key={x.key} className={`bl-sp${got ? ' got' : ''}${x.feat ? ' feat' : ''}`}>
                <Helmet k={x.key} size={x.feat ? 96 : 60} locked={!got} title={x.name} />
                <div>
                  {x.sub && <span className="bl-sp-sub">{x.sub}</span>}
                  <b>{x.name}</b>
                  <p>{x.rule}</p>
                  <div className="bl-bar">
                    <i style={{ width: `${Math.min(100, (have / x.goal) * 100)}%` }} />
                  </div>
                  <div className="bl-sp-meta">
                    <span>{got ? t('✓ conquistado', '✓ earned') : `${Math.min(have, x.goal)} ${t('de', 'of')} ${x.goal}`}</span>
                    <span>{x.unit}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </BCard>
      <p className="foot bl-s12">
        {test
          ? t(
              'Carreira das rodadas de teste: é apagada antes de 2027, junto com o ranking de teste.',
              'Test-round career: wiped before 2027, together with the test ranking.',
            )
          : t(
              'O capacete de nível aparece ao lado do apelido no ranking. Os especiais conquistados aparecem menores, logo depois do nome.',
              'The level helmet shows next to your nickname in the ranking. Earned specials show smaller, right after the name.',
            )}
      </p>
    </div>
  )
}
