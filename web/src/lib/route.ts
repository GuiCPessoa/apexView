import { useEffect, useState } from 'react'

/** Rotas no hash da URL (funciona em hospedagem estática sem configuração extra). */
export type Route =
  | { view: 'standings'; year: number | null }
  | { view: 'calendar'; year: number | null }
  | { view: 'session'; path: string | null; tab?: SessionTab; focus?: string[] }
  | { view: 'live' }
  /** Guia: `topic` abre a explicação de um tema por cima do início; 'volante' é a página do volante. */
  | { view: 'guide'; topic: string | null }
  /** Pilotos: `driver` (driverId do Jolpica) abre a carreira por cima dos cartões. */
  | { view: 'drivers'; driver: string | null }
  /** H2H: `pick` é a equipe (companheiros), 'ANT-VER' (pilotos) ou 'mercedes-ferrari' (equipes). */
  | { view: 'h2h'; mode: H2HMode; pick: string | null }
  /** Bolão: aba aberta (palpite é o início). */
  | { view: 'bolao'; tab: BolaoTab }
  /** Apoiar: página para ajudar o projeto (Pix e Ko-fi). Fica fora do topo, no rodapé. */
  | { view: 'support' }

export type BolaoTab = 'palpite' | 'ranking' | 'resultados' | 'campeoes' | 'carreira'
export const BOLAO_TABS: BolaoTab[] = ['palpite', 'ranking', 'resultados', 'campeoes', 'carreira']

export type H2HMode = 'mates' | 'drivers' | 'teams'
const H2H_SLUG: Record<H2HMode, string> = { mates: 'companheiros', drivers: 'pilotos', teams: 'equipes' }
const H2H_PICK = /^([a-z0-9]+|[A-Z]{3}-[A-Z]{3}|[a-z0-9]+-[a-z0-9]+)$/

export type SessionTab =
  | 'results'
  | 'race'
  | 'laps'
  | 'replay'
  | 'telemetry'
  | 'strategy'
  | 'pits'
  | 'duel'
  | 'highlights'

const TAB_SLUG: Record<SessionTab, string> = {
  results: '',
  race: 'corrida',
  laps: 'voltas',
  replay: 'replay',
  telemetry: 'telemetria',
  strategy: 'estrategia',
  pits: 'pit-stops',
  duel: 'duelo',
  highlights: 'destaques',
}

const DRIVER = /^[A-Z]{3}$/

export function parseRoute(hash: string): Route {
  // pilotos em foco no fim do link: #/sessao/.../corrida?foco=VER,NOR
  const [pathPart, query = ''] = hash.replace(/^#\/?/, '').split('?')
  const focus = (new URLSearchParams(query).get('foco') ?? '').split(',').filter((d) => DRIVER.test(d))
  const [view, ...rest] = pathPart.split('/').filter(Boolean)
  const year = rest[0] && /^\d{4}$/.test(rest[0]) ? Number(rest[0]) : null
  switch (view) {
    case 'calendario':
      return { view: 'calendar', year }
    case 'ao-vivo':
      return { view: 'live' }
    case 'sessao':
      return {
        view: 'session',
        path: rest.length >= 3 ? rest.slice(0, 3).join('/') : null,
        tab: (Object.entries(TAB_SLUG).find(([, slug]) => slug && slug === rest[3])?.[0] as SessionTab) ?? 'results',
        ...(focus.length ? { focus } : {}),
      }
    case 'pilotos':
      return { view: 'drivers', driver: rest[0] && /^[a-z0-9_]+$/.test(rest[0]) ? rest[0] : null }
    case 'h2h': {
      const mode = (Object.entries(H2H_SLUG).find(([, slug]) => slug === rest[0])?.[0] as H2HMode) ?? 'mates'
      return { view: 'h2h', mode, pick: rest[1] && H2H_PICK.test(rest[1]) ? rest[1] : null }
    }
    case 'bolao':
      return { view: 'bolao', tab: BOLAO_TABS.find((x) => x === rest[0]) ?? 'palpite' }
    case 'guia':
      return { view: 'guide', topic: rest[0] && /^[a-z0-9-]+$/.test(rest[0]) ? rest[0] : null }
    case 'apoiar':
      return { view: 'support' }
    default:
      return { view: 'standings', year }
  }
}


export function routeHref(route: Route): string {
  switch (route.view) {
    case 'standings':
      return `#/classificacao${route.year ? `/${route.year}` : ''}`
    case 'calendar':
      return `#/calendario${route.year ? `/${route.year}` : ''}`
    case 'live':
      return '#/ao-vivo'
    case 'support':
      return '#/apoiar'
    case 'session': {
      const tab = route.path && route.tab && route.tab !== 'results' ? `/${TAB_SLUG[route.tab]}` : ''
      const focus = route.path && route.focus?.length ? `?foco=${route.focus.join(',')}` : ''
      return `#/sessao${route.path ? `/${route.path}` : ''}${tab}${focus}`
    }
    case 'guide':
      return `#/guia${route.topic ? `/${route.topic}` : ''}`
    case 'drivers':
      return `#/pilotos${route.driver ? `/${route.driver}` : ''}`
    case 'bolao':
      return route.tab === 'palpite' ? '#/bolao' : `#/bolao/${route.tab}`
    case 'h2h':
      return route.mode === 'mates' && !route.pick ? '#/h2h' : `#/h2h/${H2H_SLUG[route.mode]}${route.pick ? `/${route.pick}` : ''}`
  }
}

/** Guarda o que a aba "Sessões" precisa lembrar (por aba do navegador; sobrevive a recarregar). */
export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const LAST_SESSION_KEY = 'apexview:last-session'
const SESSION_PATH = /^\d{4}\/[\w.-]+\/[\w.-]+$/

/** sessionStorage da aba (null se o navegador bloquear). */
export function browserStore(): KeyValueStore | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

let lastSession: string | null = null

/** Lembra a sessão aberta, para a aba "Sessões" voltar a ela depois de visitar outra tela. */
export function rememberSession(route: Route, store: KeyValueStore | null = browserStore()): void {
  if (route.view !== 'session' || !route.path || !SESSION_PATH.test(route.path)) return
  lastSession = route.path
  try {
    store?.setItem(LAST_SESSION_KEY, route.path)
  } catch {
    // armazenamento bloqueado: fica só na memória
  }
}

/** Última sessão aberta, se ainda existir entre as exportadas (`known`); senão null (a mais recente). */
export function lastSessionPath(known: (path: string) => boolean, store: KeyValueStore | null = browserStore()): string | null {
  let path = lastSession
  if (!path) {
    try {
      path = store?.getItem(LAST_SESSION_KEY) ?? null
    } catch {
      path = null
    }
  }
  return path && SESSION_PATH.test(path) && known(path) ? path : null
}

/** Só para testes: esquece a sessão guardada na memória. */
export function forgetSession(): void {
  lastSession = null
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash))
  useEffect(() => rememberSession(route), [route])
  useEffect(() => {
    let current = parseRoute(window.location.hash)
    const onChange = () => {
      const next = parseRoute(window.location.hash)
      // abrir e fechar uma explicação do Guia não muda de tela: a página fica onde estava
      const sameGuide =
        (current.view === 'guide' && next.view === 'guide' && current.topic !== 'volante' && next.topic !== 'volante') ||
        (current.view === 'drivers' && next.view === 'drivers') ||
        (current.view === 'h2h' && next.view === 'h2h') ||
        (current.view === 'bolao' && next.view === 'bolao')
      current = next
      setRoute(next)
      if (!sameGuide) window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

/** Carrega dados assíncronos e ignora respostas de requisições antigas. */
export function useAsync<T>(load: (() => Promise<T>) | null, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null })
  // As dependências vêm de quem chama (como no useEffect).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!load) return
    let cancelled = false
    setState({ data: null, error: null })
    load()
      .then((data) => !cancelled && setState({ data, error: null }))
      .catch((e: Error) => !cancelled && setState({ data: null, error: e.message }))
    return () => {
      cancelled = true
    }
  }, deps)
  return state
}
