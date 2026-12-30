import { lazy, Suspense, useEffect } from 'react'
import logoIcon from './assets/logo-icon.png'
import AppTip from './components/AppTip'
import FeedbackButton from './components/FeedbackButton'
import GuideHost from './guide/GuideHost'
import { loadIndex } from './lib/data'
import { LANGS, setLang, t, useLang } from './lib/i18n'
import { useOnlineCount } from './lib/presence'
import { lastSessionPath, routeHref, useAsync, useRoute, type Route } from './lib/route'

// Cada tela é um pedaço separado do pacote: a primeira visita só baixa e executa a tela aberta.
const views = {
  standings: () => import('./views/StandingsView'),
  calendar: () => import('./views/CalendarView'),
  session: () => import('./views/SessionView'),
  live: () => import('./views/LiveView'),
  guide: () => import('./views/GuideView'),
  drivers: () => import('./views/DriversView'),
  h2h: () => import('./views/H2HView'),
  bolao: () => import('./views/BolaoView'),
  support: () => import('./views/SupportView'),
}
const StandingsView = lazy(views.standings)
const CalendarView = lazy(views.calendar)
const SessionView = lazy(views.session)
const LiveView = lazy(views.live)
const GuideView = lazy(views.guide)
const DriversView = lazy(views.drivers)
const H2HView = lazy(views.h2h)
const BolaoView = lazy(views.bolao)
const SupportView = lazy(views.support)

/** Com o navegador ocioso, baixa as outras telas para a troca de aba ser imediata. */
function usePreloadViews() {
  useEffect(() => {
    const preload = () => Object.values(views).forEach((load) => void load().catch(() => undefined))
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(preload, { timeout: 4000 })
      return () => cancelIdleCallback(id)
    }
    const id = setTimeout(preload, 2000)
    return () => clearTimeout(id)
  }, [])
}

const TABS: { view: Route['view']; label: () => string; badge?: () => string }[] = [
  { view: 'standings', label: () => t('Classificação', 'Standings') },
  { view: 'calendar', label: () => t('Calendário', 'Calendar') },
  { view: 'session', label: () => t('Sessões', 'Sessions') },
  { view: 'drivers', label: () => t('Pilotos', 'Drivers') },
  { view: 'h2h', label: () => 'H2H' },
  { view: 'bolao', label: () => t('Bolão', 'Predictor'), badge: () => t('NOVO', 'NEW') },
  { view: 'live', label: () => t('Ao vivo', 'Live') },
  { view: 'guide', label: () => t('Guia', 'Guide') },
]

/** PT | EN no topo: troca o idioma do site inteiro (a escolha fica salva no navegador). */
function LangSwitch() {
  const lang = useLang()
  return (
    <div className="lang-switch" role="group" aria-label={t('Idioma', 'Language')}>
      {LANGS.map((l) => (
        <button
          key={l.lang}
          type="button"
          lang={l.lang === 'en' ? 'en' : 'pt-BR'}
          title={l.name}
          aria-pressed={lang === l.lang}
          onClick={() => setLang(l.lang)}
        >
          {l.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Destino de cada aba do topo: classificação e calendário mantêm o ano escolhido,
 * e "Sessões" volta à última sessão aberta (`session`).
 */
function tabRoute(view: Route['view'], route: Route, year: number | null, session: string | null): Route {
  if (view === 'session') return { view: 'session', path: route.view === 'session' ? route.path : session }
  if (view === 'live') return { view: 'live' }
  if (view === 'guide') return { view: 'guide', topic: null }
  if (view === 'drivers') return { view: 'drivers', driver: null }
  if (view === 'h2h') return { view: 'h2h', mode: 'mates', pick: null }
  if (view === 'bolao') return { view: 'bolao', tab: route.view === 'bolao' ? route.tab : 'palpite' }
  return { view, year: route.view === 'standings' || route.view === 'calendar' ? year : null }
}

/** Pessoas com o site aberto agora; some enquanto não houver número (ou sem o Firebase configurado). */
function OnlineBadge() {
  const count = useOnlineCount()
  if (count == null || count < 1) return null
  const label =
    count === 1
      ? t('1 pessoa com o apexView aberto agora', '1 person has apexView open right now')
      : t(`${count} pessoas com o apexView aberto agora`, `${count} people have apexView open right now`)
  return (
    <span className="online" title={label} aria-label={label} role="status">
      <i aria-hidden="true" />
      <b>{count}</b>
      <span className="online-word">online</span>
    </span>
  )
}

/** Trocar o idioma remonta o app: todo texto, data e número é refeito no novo idioma. */
export default function App() {
  const lang = useLang()
  return <AppBody key={lang} />
}

function AppBody() {
  const route = useRoute()
  const { data: index, error } = useAsync(loadIndex, [])
  usePreloadViews()

  const seasons = index?.seasons ?? []
  const latestYear = seasons.length ? seasons[seasons.length - 1].year : null
  const year = route.view === 'standings' || route.view === 'calendar' ? (route.year ?? latestYear) : latestYear
  // lido a cada troca de rota: o useRoute guarda a sessão aberta logo após renderizar
  const lastSession = index ? lastSessionPath((p) => index.sessions.some((s) => s.path === p)) : null

  return (
    <>
      <header className="top">
        <div className="top-inner">
          <a className="logo" href="#/">
            <img src={logoIcon} alt="" width={28} height={28} />
            <em>
              apex<span>View</span>
            </em>
          </a>
          <nav className="tabs" aria-label={t('Seções', 'Sections')}>
            {TABS.map((tab) => (
              <a
                key={tab.view}
                href={routeHref(tabRoute(tab.view, route, year, lastSession))}
                className={route.view === tab.view ? 'active' : undefined}
                aria-current={route.view === tab.view ? 'page' : undefined}
              >
                {tab.label()}
                {tab.badge && <span className="tab-new">{tab.badge()}</span>}
              </a>
            ))}
          </nav>
          {(route.view === 'standings' || route.view === 'calendar') && seasons.length > 1 && (
            <select
              value={year ?? ''}
              aria-label={t('Temporada', 'Season')}
              onChange={(e) => (window.location.hash = routeHref({ view: route.view, year: Number(e.target.value) }))}
            >
              {[...seasons].reverse().map((s) => (
                <option key={s.year} value={s.year}>
                  {s.year}
                </option>
              ))}
            </select>
          )}
          <OnlineBadge />
          <LangSwitch />
        </div>
      </header>
      <main>
        {error && <p className="notice error">{error}</p>}
        <Suspense fallback={<p className="notice">{t('Carregando…', 'Loading…')}</p>}>
          {index && route.view === 'standings' && year && <StandingsView year={year} index={index} />}
          {index && route.view === 'calendar' && year && <CalendarView year={year} index={index} />}
          {route.view === 'live' && <LiveView index={index} />}
          {index && route.view === 'session' && (
            <SessionView path={route.path} tab={route.tab ?? 'results'} focus={route.focus} index={index} />
          )}
          {route.view === 'guide' && <GuideView topic={route.topic} />}
          {index && route.view === 'drivers' && <DriversView index={index} driver={route.driver} />}
          {index && route.view === 'h2h' && <H2HView index={index} mode={route.mode} pick={route.pick} />}
          {route.view === 'bolao' && <BolaoView tab={route.tab} />}
          {route.view === 'support' && <SupportView />}
        </Suspense>
        {index && (route.view === 'standings' || route.view === 'calendar') && !year && (
          <p className="notice">
            {t('Nenhuma temporada exportada. Rode', 'No season exported. Run')} <code>python export_standings.py 2026</code>{' '}
            {t('em', 'in')} <code>pipeline/</code>.
          </p>
        )}
      </main>
      {route.view !== 'support' && (
        <a className="support-fab" href={routeHref({ view: 'support' })}>
          {t('Apoie o criador', 'Support the creator')}
        </a>
      )}
      <FeedbackButton />
      <AppTip />
      <GuideHost />
    </>
  )
}
