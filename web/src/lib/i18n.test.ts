import { afterEach, describe, expect, it } from 'vitest'
import { topicById, topics } from '../guide/topics'
import { WHEEL_CONTROLS, WHEEL_GROUPS } from '../guide/wheel'
import { formatPoints, formatSessionStart } from './data'
import { countryName, getLang, locale, ord, setLang, t } from './i18n'
import { formatLiveGap } from './live'
import { TRACK_STATUS_LABEL } from './replay'
import { SESSION_LABEL } from './session'
import { daysUntil } from './standings'
import { COMPOUND } from './tyres'
import { windDirection } from './weather'

afterEach(() => setLang('pt'))

describe('idioma', () => {
  it('fora do navegador começa em português', () => {
    expect(getLang()).toBe('pt')
    expect(t('Corrida', 'Race')).toBe('Corrida')
    expect(locale()).toBe('pt-BR')
    expect(ord(3)).toBe('3º')
  })

  it('em inglês troca textos, posições e números', () => {
    setLang('en')
    expect(t('Corrida', 'Race')).toBe('Race')
    expect(locale()).toBe('en-GB')
    expect(ord(3)).toBe('P3')
    expect(ord(null)).toBe('–')
    expect(formatPoints(0.5)).toBe('0.5')
    setLang('pt')
    expect(formatPoints(0.5)).toBe('0,5')
  })

  it('rótulos fixos acompanham o idioma', () => {
    setLang('en')
    expect(SESSION_LABEL.R).toBe('Race')
    expect(SESSION_LABEL.FP1).toBe('Practice 1')
    expect(TRACK_STATUS_LABEL.red).toBe('Red flag')
    expect(COMPOUND.SOFT.label).toBe('Soft')
    expect(formatLiveGap('LAP 34')).toBe('Lap 34')
    expect(formatLiveGap('1 L')).toBe('+1 L')
    expect(windDirection(225)).toBe('SW')
    expect(daysUntil(new Date(2026, 0, 12), new Date(2026, 0, 1))).toBe('in 11 days')
    expect(formatSessionStart(null)).toBe('TBC')
    setLang('pt')
    expect(SESSION_LABEL.R).toBe('Corrida')
    expect(windDirection(225)).toBe('SO')
  })

  it('país pelo código ISO, só em inglês', () => {
    expect(countryName('NL', 'Países Baixos')).toBe('Países Baixos')
    setLang('en')
    expect(countryName('NL', 'Países Baixos')).toBe('Netherlands')
    expect(countryName(null, 'Mônaco')).toBe('Mônaco')
  })

  it('o Guia tem todos os temas e comandos do volante em inglês', () => {
    const pt = topics()
    setLang('en')
    const en = topics()
    expect(en.map((x) => x.id)).toEqual(pt.map((x) => x.id))
    for (const [i, topic] of en.entries()) {
      expect(topic.title).not.toBe(pt[i].title)
      expect(topic.steps).toHaveLength(pt[i].steps.length)
      expect(topic.steps.map((s) => s.t)).toEqual(pt[i].steps.map((s) => s.t))
      expect(topic.practice.route).toEqual(pt[i].practice.route)
    }
    expect(topicById('pneus')?.title).toBe('Tyres')
    expect(WHEEL_CONTROLS.find((c) => c.id === 'radio')?.name).toBe('Radio')
    expect(WHEEL_CONTROLS.every((c) => c.what && c.does && c.example)).toBe(true)
    expect(WHEEL_GROUPS[0].label).toBe('Driving')
    setLang('pt')
    expect(WHEEL_CONTROLS.find((c) => c.id === 'radio')?.name).toBe('Rádio')
  })
})
