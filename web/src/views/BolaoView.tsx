import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import BolaoProfile from '../components/BolaoProfile'
import { Avatar, BCard, Face, Helmet, LoginCard, TeamLogo, TierHelmet } from '../components/BolaoParts'
import { signInWithGoogle, signOutUser, useSignedUser, type SignedUser } from '../lib/auth'
import {
  MAX_PER_RACE,
  RULES,
  countdown,
  currentRace,
  earned,
  emptyPick,
  fmtNum,
  fmtWhen,
  gridMap,
  moveSlot,
  normalizePick,
  pickComplete,
  pickFilled,
  ruleRows,
  shortName,
  specials,
  tierName,
  tierOf,
  toggleDriver,
  type Career,
  type Pick,
  type Profile,
  type Race,
  type SeasonTable,
} from '../lib/bolao'
import { errorCode, getCareer, getPick, getProfile, getProfiles, getRaces, getScope, getTable, savePick, useLoad } from '../lib/bolaoStore'
import { firebaseReady } from '../lib/firebase'
import { ord, t } from '../lib/i18n'
import { routeHref, type BolaoTab } from '../lib/route'
import { CareerPanel, ChampsPanel, ResultsPanel } from './BolaoPanels'
import './bolao.css'

// ---------- carregamento ----------

/** Relógio que anda a cada segundo (para a contagem regressiva e o fechamento). */
function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/** Aviso curto no rodapé da tela. */
function useToast(): [ReactNode, (msg: string) => void] {
  const [msg, setMsg] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const show = useCallback((m: string) => {
    setMsg(m)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMsg(null), 2600)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return [
    <div key="toast" className={`bl-toast${msg ? ' show' : ''}`} role="status" aria-live="polite">
      {msg}
    </div>,
    show,
  ]
}

const ICONS: Record<BolaoTab, ReactNode> = {
  palpite: <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />,
  ranking: <path d="M8 21V11M16 21V7M12 21V3M4 21h16" />,
  resultados: <path d="M5 12l4 4 10-10" />,
  campeoes: <path d="M7 4h10v5a5 5 0 0 1-10 0V4zM5 4h2v3a2 2 0 0 1-2-2V4zM19 4h-2v3a2 2 0 0 0 2-2V4zM9 20h6M12 14v6" />,
  carreira: (
    <>
      <path d="M3.5 14.5C3.5 8.5 7.5 4.5 13 4.5c4.8 0 7.5 3.5 7.5 7.5v3.5a2.5 2.5 0 0 1-2.5 2.5H6.5a3 3 0 0 1-3-3v-.5z" />
      <path d="M11 9.5c3-.8 6.5-.6 9.3.8" />
    </>
  ),
}

const tabLabel = (tab: BolaoTab) =>
  ({
    palpite: t('Palpite', 'Pick'),
    ranking: 'Ranking',
    resultados: t('Resultados', 'Results'),
    campeoes: t('Campeões', 'Champions'),
    carreira: t('Carreira', 'Career'),
  })[tab]

// ---------- tela ----------

export default function BolaoView({ tab }: { tab: BolaoTab }) {
  if (!firebaseReady()) {
    return <p className="notice">{t('O Bolão precisa do Firebase configurado (web/src/lib/firebase.ts).', 'The predictor needs Firebase configured (web/src/lib/firebase.ts).')}</p>
  }
  return <Bolao tab={tab} />
}

function Bolao({ tab }: { tab: BolaoTab }) {
  const { user, ready } = useSignedUser()
  const now = useNow()
  const [toast, showToast] = useToast()
  const meta = useLoad(getScope, [])
  const scope = meta.data?.scope ?? null
  const test = meta.data?.test ?? false
  const [version, setVersion] = useState(0)
  const races = useLoad(scope ? () => getRaces(scope) : null, [scope])
  const table = useLoad(scope ? () => getTable(scope) : null, [scope, version])
  const career = useLoad(scope ? () => getCareer(test) : null, [scope, test, version])

  // perfil de quem entrou (undefined = carregando)
  const [loaded, setLoaded] = useState<{ uid: string; profile: Profile | null } | null>(null)
  const profile = user && loaded?.uid === user.uid ? loaded.profile : undefined
  const setProfile = useCallback((p: Profile | null) => user && setLoaded({ uid: user.uid, profile: p }), [user])
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    if (!user) return
    let stop = false
    getProfile(user.uid)
      .then((p) => !stop && setLoaded({ uid: user.uid, profile: p }))
      .catch(() => !stop && setLoaded({ uid: user.uid, profile: null }))
    return () => {
      stop = true
    }
  }, [user])

  // fotos dos jogadores do ranking
  const rankUids = useMemo(() => (table.data?.players ?? []).slice(0, 60).map((p) => p.uid), [table.data])
  const profiles = useLoad(rankUids.length ? () => getProfiles(rankUids) : null, [rankUids.join(',')])
  const allProfiles = useMemo(() => ({ ...(profiles.data ?? {}), ...(user && profile ? { [user.uid]: profile } : {}) }), [profiles.data, user, profile])

  const raceList = races.data ?? []
  const race = currentRace(raceList, now)
  const locked = !!race && now >= race.lockAt
  const myRow = user ? table.data?.players.find((p) => p.uid === user.uid) : undefined
  const myCareerPts = user ? (career.data?.players[user.uid]?.pts ?? 0) : 0

  const login = useCallback(async () => {
    try {
      const u = await signInWithGoogle()
      if (!u) return
      const p = await getProfile(u.uid).catch(() => null)
      setLoaded({ uid: u.uid, profile: p })
      if (!p) setEditing(true)
      else showToast(t(`Bem-vindo de volta, @${p.nick}!`, `Welcome back, @${p.nick}!`))
    } catch (e) {
      const code = errorCode(e)
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return
      showToast(
        code === 'auth/popup-blocked'
          ? t('O navegador bloqueou a janela do Google. Libere pop-ups para este site.', 'The browser blocked the Google window. Allow pop-ups for this site.')
          : t('Não deu para entrar agora. Tente de novo.', "Couldn't sign in right now. Try again."),
      )
    }
  }, [showToast])

  const needProfile = useCallback(() => setEditing(true), [])

  return (
    <section className="bolao">
      <div className="hero">
        <div className="hero-title">
          <span className="kicker">
            {test ? (
              <>
                <span className="muted">{t('Rodadas de teste · ', 'Test rounds · ')}</span>
                {t('corridas de 2026 já disputadas', 'already-raced 2026 rounds')}
              </>
            ) : scope ? (
              <>
                <span className="muted">
                  {t('Temporada', 'Season')} {scope}
                  {race ? ' · ' : ''}
                </span>
                {race && t(`rodada ${race.round} de ${table.data?.roundsTotal || raceList.length}`, `round ${race.round} of ${table.data?.roundsTotal || raceList.length}`)}
              </>
            ) : (
              t('Fórmula 1 · só por diversão', 'Formula 1 · just for fun')
            )}
          </span>
          <h1>{t('Bolão', 'Predictor')}</h1>
          <p>
            {t(
              'Palpite o resultado de cada GP e some pontos. Só diversão: sem apostas e sem prêmios. Os palpites de todos aparecem quando a rodada fecha.',
              "Predict each Grand Prix and score points. Just for fun: no betting and no prizes. Everyone's picks show up when the round locks.",
            )}
          </p>
        </div>
        <div className="hero-stats">
          {user && myRow && (
            <div className="stat">
              <span className="stat-label">{t('Seus pontos', 'Your points')}</span>
              <span className="stat-value">{fmtNum(myRow.total)} pts</span>
              <span className="bl-stat-sub">
                {ord(myRow.rank)} {t('de', 'of')} {table.data?.players.length}
                {myRow.last != null && table.data?.rounds.length ? ` · +${myRow.last} ${t('em', 'in')} ${shortName(table.data.rounds[table.data.rounds.length - 1].name)}` : ''}
              </span>
            </div>
          )}
          {user && career.data !== undefined && (
            <a className="stat bl-helmet-stat" href={routeHref({ view: 'bolao', tab: 'carreira' })} title={t('Ver carreira', 'See career')}>
              <TierHelmet pts={myCareerPts} size={46} />
              <span>
                <span className="stat-label">{t('Seu capacete', 'Your helmet')}</span>
                <span className="stat-value">{tierName(tierOf(myCareerPts))}</span>
                <span className="bl-stat-sub">
                  {fmtNum(myCareerPts)} {t('pts na conta', 'account pts')}
                </span>
              </span>
            </a>
          )}
          {race && (
            <div className={`stat${locked ? ' bl-locked' : ''}`}>
              <span className="stat-label">
                {shortName(race.name)} · {race.test ? t('fecha em', 'locks in') : t('fecha na classificação', 'locks at qualifying')}
              </span>
              <span className="bl-countdown">{locked ? t('fechado', 'locked') : countdown(race.lockAt - now)}</span>
              <span className="bl-stat-sub">
                {fmtWhen(race.lockAt)} {t('(seu fuso)', '(your time)')}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="bl-topbar">
        <nav className="bl-modes" aria-label={t('Bolão', 'Predictor')}>
          {(['palpite', 'ranking', 'resultados', 'campeoes', 'carreira'] as BolaoTab[]).map((x) => (
            <a key={x} href={routeHref({ view: 'bolao', tab: x })} className={tab === x ? 'on' : undefined} aria-current={tab === x ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                {ICONS[x]}
              </svg>
              {tabLabel(x)}
            </a>
          ))}
        </nav>
        {ready &&
          (user ? (
            <button type="button" className="bl-me" onClick={() => setEditing(true)} title={t('Editar perfil', 'Edit profile')}>
              <Avatar profile={profile} nick={profile?.nick ?? user.name ?? '?'} />
              <span className="bl-me-nick">{profile ? `@${profile.nick}` : t('Criar perfil', 'Create profile')}</span>
              <TierHelmet pts={myCareerPts} size={22} />
            </button>
          ) : (
            <button type="button" className="bl-login-btn" onClick={login}>
              {t('Entrar', 'Sign in')}
            </button>
          ))}
      </div>

      {meta.error && <p className="notice error">{t('Não deu para abrir o Bolão agora. Tente recarregar a página.', "Couldn't open the predictor right now. Try reloading the page.")}</p>}
      {meta.data === null && (
        <p className="notice">
          {t(
            'O Bolão abre com a próxima corrida. Enquanto isso, crie seu perfil e veja como funciona a pontuação.',
            'The predictor opens with the next race. Meanwhile, create your profile and see how scoring works.',
          )}
        </p>
      )}

      {tab === 'palpite' && (
        <PalpitePanel
          race={race}
          loading={meta.data === undefined || (!!scope && races.data === undefined)}
          locked={locked}
          user={ready ? user : null}
          profile={profile}
          onLogin={login}
          onNeedProfile={needProfile}
          toast={showToast}
        />
      )}
      {tab === 'ranking' && <RankingPanel table={table.data} career={career.data} profiles={allProfiles} user={user} />}
      {tab === 'resultados' && scope && <ResultsPanel scope={scope} table={table.data} races={raceList} user={user} onLogin={login} />}
      {tab === 'campeoes' && <ChampsPanel scope={scope} now={now} user={user} onLogin={login} toast={showToast} />}
      {tab === 'carreira' && <CareerPanel career={career.data} user={user} test={test} onLogin={login} />}

      <p className="foot">
        {t(
          'Bolão do apexView: só por diversão, sem dinheiro e sem prêmios. Resultados: FastF1 e Jolpica-F1, conferidos a cada 30 min.',
          "apexView's predictor: just for fun, no money and no prizes. Results: FastF1 and Jolpica-F1, checked every 30 min.",
        )}
      </p>
      {editing && user && profile !== undefined && (
        <BolaoProfile
          uid={user.uid}
          profile={profile}
          suggestion={user.name}
          onClose={() => setEditing(false)}
          onSaved={(p) => {
            setProfile(p)
            setEditing(false)
            setVersion((v) => v + 1)
            showToast(t('Perfil salvo.', 'Profile saved.'))
          }}
          onSignOut={() => {
            setEditing(false)
            void signOutUser()
          }}
        />
      )}
      {toast}
    </section>
  )
}

// ---------- palpite ----------

interface PalpiteProps {
  race: Race | null
  loading: boolean
  locked: boolean
  user: SignedUser | null
  profile: Profile | null | undefined
  onLogin: () => void
  onNeedProfile: () => void
  toast: (msg: string) => void
}

function PalpitePanel({ race, loading, locked, user, profile, onLogin, onNeedProfile, toast }: PalpiteProps) {
  const [pick, setPick] = useState<Pick>(emptyPick)
  const [target, setTarget] = useState<number | null>(null)
  const [saved, setSaved] = useState<'no' | 'yes' | 'saving'>('no')
  const [loadedFor, setLoadedFor] = useState<string | null>(null)

  // palpite já salvo nesta corrida
  const key = user && race ? `${race.id}/${user.uid}` : null
  useEffect(() => {
    if (!key || !user || !race) return
    let stop = false
    getPick(race.id, user.uid)
      .then((p) => {
        if (stop) return
        setPick(normalizePick(p))
        setSaved(p ? 'yes' : 'no')
        setLoadedFor(key)
      })
      .catch(() => !stop && setLoadedFor(key))
    return () => {
      stop = true
    }
  }, [key, user, race])

  const byCode = useMemo(() => gridMap(race?.grid ?? []), [race])
  const teamName = (k: string) => race?.teams.find((x) => x.key === k)?.name ?? k

  if (loading) return <p className="loading">{t('Carregando…', 'Loading…')}</p>
  if (!race) {
    return (
      <div className="bl-grid">
        <BCard title={t('Nenhuma corrida aberta', 'No race open')} span={8}>
          <p className="muted">
            {t(
              'A próxima corrida abre para palpites assim que o calendário dela sair. Os palpites fecham quando a classificação começa.',
              'The next race opens for picks as soon as its schedule is out. Picks lock when qualifying starts.',
            )}
          </p>
          {!user && <LoginCard onLogin={onLogin} />}
        </BCard>
        <RulesCard span={4} />
      </div>
    )
  }

  const canEdit = !!user && !locked && loadedFor === key
  const change = (next: Partial<Pick>) => {
    setPick((p) => ({ ...p, ...next }))
    setSaved('no')
  }
  const complete = pickComplete(pick)
  const placed = pick.top10.filter(Boolean).length
  const firstEmpty = pick.top10.indexOf(null)

  async function save() {
    if (!user || !race || !complete) return
    if (!profile) return onNeedProfile()
    setSaved('saving')
    try {
      await savePick(race.id, user.uid, pick)
      setSaved('yes')
      toast(t('Palpite salvo.', 'Pick saved.'))
    } catch (e) {
      setSaved('no')
      toast(
        errorCode(e) === 'permission-denied'
          ? t('Os palpites desta corrida já fecharam.', 'Picks for this race are locked.')
          : t('Não deu para salvar agora. Confira a conexão e tente de novo.', "Couldn't save right now. Check your connection and try again."),
      )
    }
  }

  const pickers = (k: 'pole' | 'fl') => (
    <div className="bl-faces" role="group" aria-label={k === 'pole' ? 'Pole position' : t('Volta mais rápida', 'Fastest lap')}>
      {race.grid.map((g) => (
        <button key={g.driver} type="button" className={pick[k] === g.driver ? 'on' : undefined} aria-pressed={pick[k] === g.driver} title={g.name} onClick={() => change({ [k]: pick[k] === g.driver ? null : g.driver })}>
          <Face code={g.driver} color={g.color} />
          {g.driver}
        </button>
      ))}
    </div>
  )
  const shown = (k: 'pole' | 'fl') =>
    pick[k] ? (
      <>
        {t('Seu palpite', 'Your pick')}: <b>{byCode[pick[k]!]?.name ?? pick[k]}</b> · {byCode[pick[k]!]?.team}
      </>
    ) : (
      t('Toque num piloto', 'Tap a driver')
    )

  return (
    <>
      {!user && <LoginCard onLogin={onLogin} />}
      {user && profile === null && (
        <LoginCard
          onLogin={onNeedProfile}
          title={t('Falta o seu perfil', 'Your profile is missing')}
          text={t('Escolha um apelido para aparecer no ranking.', 'Pick a nickname to show up in the ranking.')}
        />
      )}
      {locked && (
        <div className="bl-locked-note">
          <span aria-hidden="true">🔒</span>
          <div>
            <b>{t('Palpites fechados.', 'Picks are locked.')}</b>{' '}
            <span className="muted">
              {race.test
                ? t('Os pontos saem na próxima conferência do robô (a cada 30 min).', 'Points come out at the next robot check (every 30 min).')
                : t('A classificação começou: agora os palpites de todos ficam visíveis e os pontos saem depois da corrida.', "Qualifying has started: everyone's picks are now visible and points come out after the race.")}
            </span>
          </div>
        </div>
      )}
      <div className="bl-grid">
        <div className="bl-s8 bl-stack">
          <div className="bl-grid">
            <BCard title={t('Ordem de chegada', 'Finishing order')} aside={t('1º ao 10º · os 3 primeiros são o pódio', '1st to 10th · the top 3 are the podium')} span={5} className={canEdit ? '' : 'bl-off'}>
              <ol className="bl-slots">
                {pick.top10.map((d, i) => {
                  const g = d ? byCode[d] : null
                  const isTarget = canEdit && (target === i || (target == null && i === firstEmpty))
                  const cls = `bl-slot${i < 3 ? ' podium' : ''}${d ? '' : ' empty'}${isTarget ? ' target' : ''}`
                  if (!d)
                    return (
                      <li key={i} className={cls} onClick={() => canEdit && setTarget(i)}>
                        <span className="bl-pos">{ord(i + 1)}</span>
                        <span />
                        <span className="bl-hint">{isTarget ? t('escolha no grid →', 'pick from the grid →') : t('vazio', 'empty')}</span>
                        <span />
                      </li>
                    )
                  return (
                    <li key={i} className={cls}>
                      <span className="bl-pos">{ord(i + 1)}</span>
                      <Face code={d} color={g?.color} />
                      <span className="bl-who">
                        <b>{d}</b>
                        <small>
                          {g?.name ?? d} · {g?.team}
                        </small>
                      </span>
                      <span className="bl-acts">
                        <button type="button" aria-label={t('Subir', 'Move up')} disabled={i === 0} onClick={() => change({ top10: moveSlot(pick.top10, i, -1) })}>
                          ▲
                        </button>
                        <button type="button" aria-label={t('Descer', 'Move down')} disabled={i === 9} onClick={() => change({ top10: moveSlot(pick.top10, i, 1) })}>
                          ▼
                        </button>
                        <button
                          type="button"
                          aria-label={t('Tirar', 'Remove')}
                          onClick={() => {
                            const next = [...pick.top10]
                            next[i] = null
                            change({ top10: next })
                            setTarget(i)
                          }}
                        >
                          ✕
                        </button>
                      </span>
                    </li>
                  )
                })}
              </ol>
              <div className="bl-slots-foot">
                <button
                  type="button"
                  className="bl-ghost"
                  onClick={() => {
                    change({ top10: race.grid.slice(0, 10).map((g) => g.driver) })
                    setTarget(null)
                  }}
                >
                  {t('Preencher pelo campeonato', 'Fill from the standings')}
                </button>
                <button
                  type="button"
                  className="bl-ghost"
                  onClick={() => {
                    change({ top10: Array(10).fill(null) })
                    setTarget(0)
                  }}
                >
                  {t('Limpar', 'Clear')}
                </button>
              </div>
            </BCard>
            <BCard title="Grid" aside={t(`${placed} de 10 escolhidos`, `${placed} of 10 picked`)} span={7} className={canEdit ? '' : 'bl-off'}>
              <p className="bl-pool-note">
                {t('Toque num piloto para pôr na próxima posição livre (ou na posição marcada em vermelho).', 'Tap a driver to put them in the next free spot (or the spot marked in red).')}
              </p>
              <div className="bl-pool">
                {race.teams.map((team) => (
                  <div key={team.key} className="bl-team-pair" style={{ ['--c' as string]: team.color }}>
                    <span className="bl-tn">
                      <TeamLogo team={team} />
                      {team.name}
                    </span>
                    {team.drivers.map((d) => {
                      const at = pick.top10.indexOf(d)
                      return (
                        <button
                          key={d}
                          type="button"
                          className={`bl-chip${at >= 0 ? ' on' : ''}`}
                          style={{ ['--c' as string]: team.color }}
                          aria-pressed={at >= 0}
                          onClick={() => {
                            const r = toggleDriver(pick.top10, target, d)
                            if (!r) return toast(t('As 10 posições estão cheias: tire um piloto antes.', 'All 10 spots are full: remove a driver first.'))
                            change({ top10: r.top10 })
                            setTarget(r.target)
                          }}
                        >
                          <Face code={d} color={team.color} />
                          {d}
                          {at >= 0 && <small>{ord(at + 1)}</small>}
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            </BCard>
          </div>
          <BCard title={t('Perguntas da corrida', 'Race questions')} aside={t('opcionais', 'optional')} className={canEdit ? '' : 'bl-off'}>
            <div className="bl-qs">
              <div className="bl-q">
                <div className="bl-q-top">
                  <b>{t('Vai ter safety car?', 'Will there be a safety car?')}</b>
                  <span>{RULES.sc} pts</span>
                </div>
                <p>{t('Safety car de verdade na corrida. O virtual (VSC) não conta.', "A real safety car in the race. The virtual one (VSC) doesn't count.")}</p>
                <div className="bl-seg">
                  {[true, false].map((v) => (
                    <button key={String(v)} type="button" className={pick.sc === v ? 'on' : undefined} aria-pressed={pick.sc === v} onClick={() => change({ sc: pick.sc === v ? null : v })}>
                      {v ? t('Sim', 'Yes') : t('Não', 'No')}
                    </button>
                  ))}
                </div>
              </div>
              <div className="bl-q">
                <div className="bl-q-top">
                  <b>{t('Quantos abandonos?', 'How many retirements?')}</b>
                  <span>{RULES.dnf} pts</span>
                </div>
                <p>{t('Pilotos que largam e não terminam a corrida.', 'Drivers who start but do not finish.')}</p>
                <div className="bl-seg">
                  {[0, 1, 2, 3].map((v) => (
                    <button key={v} type="button" className={pick.dnf === v ? 'on' : undefined} aria-pressed={pick.dnf === v} onClick={() => change({ dnf: pick.dnf === v ? null : v })}>
                      {v === 3 ? '3+' : v}
                    </button>
                  ))}
                </div>
              </div>
              <div className="bl-q">
                <div className="bl-q-top">
                  <b>Pole position</b>
                  <span>{RULES.pole} pts</span>
                </div>
                <p>{t('Quem larga em 1º.', 'Who starts first.')}</p>
                {pickers('pole')}
                <span className="bl-faces-pick">{shown('pole')}</span>
              </div>
              <div className="bl-q">
                <div className="bl-q-top">
                  <b>{t('Volta mais rápida', 'Fastest lap')}</b>
                  <span>{RULES.fl} pts</span>
                </div>
                <p>{t('Melhor volta da corrida.', 'Best lap of the race.')}</p>
                {pickers('fl')}
                <span className="bl-faces-pick">{shown('fl')}</span>
              </div>
              <div className="bl-q bl-q-wide">
                <div className="bl-q-top">
                  <b>{t('Equipe que mais pontua', 'Top-scoring team')}</b>
                  <span>{RULES.team} pts</span>
                </div>
                <p>
                  {t(
                    'Soma dos pontos dos dois pilotos na corrida. Em caso de empate, vale qualquer uma das empatadas.',
                    "Both drivers' race points added up. On a tie, any of the tied teams counts.",
                  )}
                </p>
                <div className="bl-faces teams" role="group" aria-label={t('Equipe que mais pontua', 'Top-scoring team')}>
                  {race.teams.map((team) => (
                    <button key={team.key} type="button" className={pick.team === team.key ? 'on' : undefined} aria-pressed={pick.team === team.key} title={team.name} onClick={() => change({ team: pick.team === team.key ? null : team.key })}>
                      <span className="bl-tlogo" style={{ ['--c' as string]: team.color }}>
                        <TeamLogo team={team} />
                      </span>
                      {team.name}
                    </button>
                  ))}
                </div>
                <span className="bl-faces-pick">
                  {pick.team ? (
                    <>
                      {t('Seu palpite', 'Your pick')}: <b>{teamName(pick.team)}</b>
                    </>
                  ) : (
                    t('Toque numa equipe', 'Tap a team')
                  )}
                </span>
              </div>
            </div>
          </BCard>
        </div>
        <aside className="bl-s4 bl-stack">
          <RulesCard>
            {user && !locked && (
              <div className="bl-save-row">
                <div className="bl-progress" aria-hidden="true">
                  <i style={{ width: `${(pickFilled(pick) / 15) * 100}%` }} />
                </div>
                <button type="button" className="bl-save" disabled={!complete || saved !== 'no' || loadedFor !== key} onClick={save}>
                  {saved === 'saving' ? t('Salvando…', 'Saving…') : saved === 'yes' ? t('Palpite salvo', 'Pick saved') : t('Salvar palpite', 'Save pick')}
                </button>
                <span className={`bl-save-state${saved === 'yes' ? ' ok' : ''}`}>
                  {saved === 'yes'
                    ? t('✓ Dá para mudar até a classificação.', '✓ You can change it until qualifying.')
                    : complete
                      ? t('As perguntas são opcionais.', 'The questions are optional.')
                      : t(`Faltam ${10 - placed} posições na ordem de chegada.`, `${10 - placed} finishing spots to go.`)}
                </span>
              </div>
            )}
          </RulesCard>
          <BCard title={t('Como funciona', 'How it works')}>
            <ul className="bl-rules bl-plain">
              <li>{t('Dá para mudar o palpite até a classificação começar.', 'You can change your pick until qualifying starts.')}</li>
              <li>{t('Ninguém vê o palpite dos outros antes de fechar.', "Nobody sees other players' picks before the lock.")}</li>
              <li>{t('Os pontos saem com o resultado oficial, e mudam se houver punição depois da corrida.', 'Points come with the official result, and change if there is a post-race penalty.')}</li>
              {race.test && (
                <li>
                  {t(
                    'Rodada de teste: a corrida já aconteceu. Serve para testar o Bolão; o ranking de teste é apagado antes de 2027.',
                    'Test round: the race already happened. It is for trying out the predictor; the test ranking is wiped before 2027.',
                  )}
                </li>
              )}
            </ul>
          </BCard>
        </aside>
      </div>
    </>
  )
}

function RulesCard({ span, children }: { span?: number; children?: ReactNode }) {
  return (
    <BCard title={t('Quanto vale', 'Scoring')} aside={t('por GP', 'per GP')} span={span}>
      <ul className="bl-rules">
        {ruleRows().map(([k, v]) => (
          <li key={k}>
            <span>{k}</span>
            <span>{v}</span>
          </li>
        ))}
        <li className="total">
          <span>{t('Máximo por GP', 'Max per GP')}</span>
          <span>{MAX_PER_RACE}</span>
        </li>
      </ul>
      {children}
    </BCard>
  )
}

// ---------- ranking ----------

function RankingPanel({ table, career, profiles, user }: { table: SeasonTable | null | undefined; career: Career | null | undefined; profiles: Record<string, Profile>; user: SignedUser | null }) {
  const [filter, setFilter] = useState<'geral' | 'rodada'>('geral')
  if (table === undefined) return <p className="loading">{t('Carregando…', 'Loading…')}</p>
  if (!table || !table.players.length)
    return <p className="notice">{t('O ranking aparece depois da primeira corrida pontuada.', 'The ranking shows up after the first scored race.')}</p>

  const lastName = table.rounds.length ? shortName(table.rounds[table.rounds.length - 1].name) : ''
  const rows = filter === 'rodada' ? [...table.players].filter((p) => p.last != null).sort((a, b) => (b.last ?? 0) - (a.last ?? 0)) : table.players
  const value = (p: (typeof rows)[number]) => (filter === 'rodada' ? (p.last ?? 0) : p.total)
  const careerOf = (uid: string) => career?.players[uid]
  const nickOf = (p: (typeof rows)[number]) => profiles[p.uid]?.nick ?? p.nick
  const minis = (uid: string) => {
    const sp = earned(careerOf(uid)?.got)
    const names = Object.fromEntries(specials().map((s) => [s.key, s.name]))
    return sp.length ? (
      <span className="bl-sp-mini">
        {sp.map((k) => (
          <Helmet key={k} k={k} size={20} title={names[k]} />
        ))}
      </span>
    ) : null
  }

  return (
    <>
      <div className="bl-podium-users">
        {rows.slice(0, 3).map((p, i) => (
          <div key={p.uid} className={`bl-pu${i === 0 ? ' first' : ''}`}>
            <span className="bl-rk">{i + 1}</span>
            <Avatar profile={profiles[p.uid]} nick={nickOf(p)} color={p.color} size={40} />
            <b>
              <TierHelmet pts={careerOf(p.uid)?.pts ?? 0} size={28} />
              {nickOf(p)}
              {user?.uid === p.uid ? ` ${t('(você)', '(you)')}` : ''}
            </b>
            <div className="bl-pts">
              {fmtNum(value(p))}
              <small>pts</small>
            </div>
            <div className="bl-sub">
              {filter === 'rodada'
                ? `${t('em', 'in')} ${lastName}`
                : `${p.last != null ? `+${p.last} ${t('em', 'in')} ${lastName} · ` : ''}${p.podiums} ${t('pódios exatos', 'exact podiums')}`}
            </div>
          </div>
        ))}
      </div>
      <BCard
        title="Ranking"
        aside={
          <div className="bl-filters">
            <button type="button" className={filter === 'geral' ? 'on' : undefined} onClick={() => setFilter('geral')}>
              {t('Geral', 'Overall')}
            </button>
            <button type="button" className={filter === 'rodada' ? 'on' : undefined} onClick={() => setFilter('rodada')}>
              {t('Última rodada', 'Last round')}
            </button>
          </div>
        }
      >
        <div className="bl-table-wrap">
          <table className="bl-table">
            <thead>
              <tr>
                <th className="num">Pos</th>
                <th>{t('Jogador', 'Player')}</th>
                <th className="num">{filter === 'rodada' ? lastName : t('Pontos', 'Points')}</th>
                <th className="num bl-hide-sm">{lastName}</th>
                <th className="num bl-hide-sm">{t('Pódios exatos', 'Exact podiums')}</th>
                <th className="num">{t('Var.', 'Chg.')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p, i) => {
                const mv = p.prev != null ? p.prev - p.rank : null
                return (
                  <tr key={p.uid} className={user?.uid === p.uid ? 'me' : undefined}>
                    <td className="num">{ord(i + 1)}</td>
                    <td>
                      <span className="bl-user">
                        <Avatar profile={profiles[p.uid]} nick={nickOf(p)} color={p.color} />
                        <TierHelmet pts={careerOf(p.uid)?.pts ?? 0} size={28} />
                        <span>
                          {nickOf(p)}
                          {user?.uid === p.uid && <small> {t('(você)', '(you)')}</small>}
                          {minis(p.uid)}
                        </span>
                      </span>
                    </td>
                    <td className="num">
                      <b>{fmtNum(value(p))}</b>
                    </td>
                    <td className="num bl-hide-sm">{p.last != null ? `+${p.last}` : '—'}</td>
                    <td className="num bl-hide-sm">{p.podiums}</td>
                    <td className="num">
                      {filter === 'rodada' || mv == null ? (
                        <span className="bl-mv-eq">—</span>
                      ) : mv > 0 ? (
                        <span className="bl-mv-up">▲{mv}</span>
                      ) : mv < 0 ? (
                        <span className="bl-mv-down">▼{-mv}</span>
                      ) : (
                        <span className="bl-mv-eq">=</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </BCard>
      <p className="foot">
        {t(
          'Empate: desempata quem acertou mais pódios exatos. A variação compara com a posição antes da última rodada.',
          'Ties are broken by exact podiums. The change compares with the position before the last round.',
        )}
        {table.champ ? ` ${t('Os bônus de campeão (50 pts cada) já estão somados.', 'Champion bonuses (50 pts each) are included.')}` : ''}
      </p>
    </>
  )
}

