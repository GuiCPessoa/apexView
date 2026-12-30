import { describe, expect, it } from 'vitest'
import {
  APP_TIP_MAX_VISITS,
  EMPTY_APP_TIP,
  appTipForVisit,
  parseAppTipState,
  platformFromUserAgent,
  type AppTipEnv,
} from './appTip'

const phone: AppTipEnv = { mobile: true, standalone: false, newVisit: true }

describe('popup do app', () => {
  it('aparece nas primeiras visitas no celular', () => {
    let state = EMPTY_APP_TIP
    for (let i = 1; i <= APP_TIP_MAX_VISITS; i++) {
      const r = appTipForVisit(state, phone)
      expect(r.show).toBe(true)
      expect(r.state.visits).toBe(i)
      state = r.state
    }
  })

  it('some depois da última visita prevista', () => {
    const state = { visits: APP_TIP_MAX_VISITS, dismissed: false }
    const r = appTipForVisit(state, phone)
    expect(r.show).toBe(false)
    expect(r.state.visits).toBe(APP_TIP_MAX_VISITS + 1)
  })

  it('não aparece depois de "Não mostrar de novo"', () => {
    expect(appTipForVisit({ visits: 1, dismissed: true }, phone).show).toBe(false)
  })

  it('não conta nem mostra no computador', () => {
    const r = appTipForVisit(EMPTY_APP_TIP, { ...phone, mobile: false })
    expect(r).toEqual({ state: EMPTY_APP_TIP, show: false })
  })

  it('não conta nem mostra no app já instalado', () => {
    const r = appTipForVisit(EMPTY_APP_TIP, { ...phone, standalone: true })
    expect(r).toEqual({ state: EMPTY_APP_TIP, show: false })
  })

  it('um reload na mesma aba não conta de novo', () => {
    const r = appTipForVisit({ visits: 1, dismissed: false }, { ...phone, newVisit: false })
    expect(r).toEqual({ state: { visits: 1, dismissed: false }, show: false })
  })
})

describe('estado salvo', () => {
  it('lê valores válidos e ignora lixo', () => {
    expect(parseAppTipState('{"visits":2,"dismissed":true}')).toEqual({ visits: 2, dismissed: true })
    expect(parseAppTipState(null)).toEqual(EMPTY_APP_TIP)
    expect(parseAppTipState('não é json')).toEqual(EMPTY_APP_TIP)
    expect(parseAppTipState('{"visits":"muitas"}')).toEqual({ visits: 0, dismissed: false })
  })
})

describe('plataforma', () => {
  it('identifica iPhone, iPad e Android', () => {
    expect(platformFromUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe('ios')
    expect(platformFromUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBe('ios')
    expect(platformFromUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 7)')).toBe('android')
    expect(platformFromUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe('other')
  })
})
