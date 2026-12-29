import { beforeEach, describe, expect, it } from 'vitest'
import { forgetSession, lastSessionPath, parseRoute, rememberSession, routeHref, type KeyValueStore } from './route'

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }
}

const all = () => true

describe('Guia e links com foco', () => {
  it('lê e escreve as rotas do Guia', () => {
    expect(parseRoute('#/guia')).toEqual({ view: 'guide', topic: null })
    expect(parseRoute('#/guia/pit-stop')).toEqual({ view: 'guide', topic: 'pit-stop' })
    expect(parseRoute('#/guia/<script>')).toEqual({ view: 'guide', topic: null })
    expect(routeHref({ view: 'guide', topic: 'volante' })).toBe('#/guia/volante')
  })

  it('lê e escreve as rotas de Pilotos', () => {
    expect(parseRoute('#/pilotos')).toEqual({ view: 'drivers', driver: null })
    expect(parseRoute('#/pilotos/max_verstappen')).toEqual({ view: 'drivers', driver: 'max_verstappen' })
    expect(routeHref({ view: 'drivers', driver: 'hamilton' })).toBe('#/pilotos/hamilton')
  })

  it('rotas do H2H', () => {
    expect(parseRoute('#/h2h')).toEqual({ view: 'h2h', mode: 'mates', pick: null })
    expect(parseRoute('#/h2h/companheiros/mercedes')).toEqual({ view: 'h2h', mode: 'mates', pick: 'mercedes' })
    expect(parseRoute('#/h2h/pilotos/ANT-VER')).toEqual({ view: 'h2h', mode: 'drivers', pick: 'ANT-VER' })
    expect(parseRoute('#/h2h/equipes/mercedes-ferrari')).toEqual({ view: 'h2h', mode: 'teams', pick: 'mercedes-ferrari' })
    expect(parseRoute('#/h2h/pilotos/<script>')).toEqual({ view: 'h2h', mode: 'drivers', pick: null })
    expect(routeHref({ view: 'h2h', mode: 'mates', pick: null })).toBe('#/h2h')
    expect(routeHref({ view: 'h2h', mode: 'drivers', pick: 'ANT-VER' })).toBe('#/h2h/pilotos/ANT-VER')
    expect(routeHref({ view: 'h2h', mode: 'teams', pick: null })).toBe('#/h2h/equipes')
  })

  it('leva os pilotos em foco e as novas âncoras da sessão', () => {
    const route = parseRoute('#/sessao/2026/21-las-vegas/R/estrategia?foco=VER,NOR,xx')
    expect(route).toEqual({ view: 'session', path: '2026/21-las-vegas/R', tab: 'strategy', focus: ['VER', 'NOR'] })
    expect(routeHref(route)).toBe('#/sessao/2026/21-las-vegas/R/estrategia?foco=VER,NOR')
    expect(routeHref({ view: 'session', path: '2026/21-las-vegas/Q', tab: 'highlights' })).toBe('#/sessao/2026/21-las-vegas/Q/destaques')
  })
})

describe('página Apoiar', () => {
  it('lê e escreve a rota', () => {
    expect(parseRoute('#/apoiar')).toEqual({ view: 'support' })
    expect(routeHref({ view: 'support' })).toBe('#/apoiar')
  })
})

describe('parseRoute / routeHref', () => {
  it('lê e monta a rota de uma sessão', () => {
    const route = parseRoute('#/sessao/2026/monaco/Q/telemetria')
    expect(route).toEqual({ view: 'session', path: '2026/monaco/Q', tab: 'telemetry' })
    expect(routeHref(route)).toBe('#/sessao/2026/monaco/Q/telemetria')
  })
})

describe('última sessão aberta', () => {
  beforeEach(() => forgetSession())

  it('sem sessão escolhida, a aba Sessões abre a mais recente (null)', () => {
    expect(lastSessionPath(all, memoryStore())).toBeNull()
  })

  it('lembra a sessão escolhida depois de visitar outra tela', () => {
    const store = memoryStore()
    rememberSession(parseRoute('#/sessao/2026/monaco/Q'), store)
    rememberSession(parseRoute('#/calendario/2026'), store)
    rememberSession(parseRoute('#/ao-vivo'), store)
    expect(lastSessionPath(all, store)).toBe('2026/monaco/Q')
  })

  it('a escolha mais nova vence, e a sessão sem caminho não apaga a anterior', () => {
    const store = memoryStore()
    rememberSession(parseRoute('#/sessao/2026/monaco/Q'), store)
    rememberSession(parseRoute('#/sessao/2026/spa/R'), store)
    rememberSession(parseRoute('#/sessao'), store)
    expect(lastSessionPath(all, store)).toBe('2026/spa/R')
  })

  it('recupera do armazenamento da aba depois de recarregar a página', () => {
    const store = memoryStore()
    rememberSession(parseRoute('#/sessao/2025/monza/R'), store)
    forgetSession()
    expect(lastSessionPath(all, store)).toBe('2025/monza/R')
  })

  it('ignora sessão que não existe mais entre as exportadas ou valor estranho guardado', () => {
    const store = memoryStore()
    rememberSession(parseRoute('#/sessao/2025/monza/R'), store)
    expect(lastSessionPath(() => false, store)).toBeNull()
    forgetSession()
    store.data.set('apexview:last-session', 'javascript:alert(1)')
    expect(lastSessionPath(all, store)).toBeNull()
  })

  it('funciona sem armazenamento (bloqueado pelo navegador)', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('bloqueado')
      },
      setItem: () => {
        throw new Error('bloqueado')
      },
    }
    rememberSession(parseRoute('#/sessao/2026/monaco/R'), broken)
    expect(lastSessionPath(all, broken)).toBe('2026/monaco/R')
    forgetSession()
    expect(lastSessionPath(all, broken)).toBeNull()
  })
})
