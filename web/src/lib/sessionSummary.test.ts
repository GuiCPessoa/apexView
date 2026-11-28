import { describe, expect, it } from 'vitest'
import type { DriverResult, Lap } from '../types/data'
import { cleanPace, compoundsUsed, duelSeries, finishes, lapsLed, pitSummary, shownPair } from './sessionSummary'

const lap = (driver: string, n: number, endTime: number, extra: Partial<Lap> = {}): Lap => ({
  driver,
  lap: n,
  lapTime: 90,
  sector1: 30,
  sector2: 30,
  sector3: 30,
  position: null,
  compound: 'MEDIUM',
  stint: 1,
  tyreLife: n,
  freshTyre: true,
  trackStatus: '1',
  pitIn: false,
  pitOut: false,
  startTime: endTime - 90,
  endTime,
  pitInTime: null,
  pitOutTime: null,
  personalBest: false,
  deleted: false,
  speedTrap: null,
  segment: null,
  ...extra,
})

const res = (driver: string, position: number | null, classifiedPosition: string): DriverResult => ({
  driver,
  number: null,
  fullName: null,
  team: null,
  teamColor: null,
  position,
  classifiedPosition,
  gridPosition: position,
  status: null,
  points: null,
  q1: null,
  q2: null,
  q3: null,
})

const results = [res('VER', 1, '1'), res('NOR', 2, '2'), res('ALB', 3, '3'), res('LIN', 4, 'R')]
const laps = [
  lap('VER', 1, 100, { position: 1 }),
  lap('VER', 2, 190, { position: 2 }),
  lap('VER', 3, 280, { position: 1 }),
  lap('NOR', 1, 100.5, { position: 2 }),
  lap('NOR', 2, 189.8, { position: 1 }),
  lap('NOR', 3, 280.639, { position: 2 }),
  lap('ALB', 1, 103),
  lap('ALB', 2, 200),
  lap('LIN', 1, 104),
]

describe('finishes', () => {
  it('vencedor, diferença na mesma volta, voltas atrás e abandono', () => {
    const f = finishes(laps, results)
    expect(f.get('VER')).toEqual({ label: 'Vencedor', seconds: 0 })
    expect(f.get('NOR')).toEqual({ label: '+0.639', seconds: 0.639 })
    expect(f.get('ALB')).toEqual({ label: '+1 V', seconds: null })
    expect(f.get('LIN')?.label).toBe('Abandono')
  })
})

describe('resumo do piloto', () => {
  it('voltas na liderança e compostos por stint', () => {
    expect(lapsLed(laps, 'VER')).toBe(2)
    const stints = [lap('X', 1, 1, { stint: 1, compound: 'SOFT' }), lap('X', 2, 2, { stint: 2, compound: 'HARD' }), lap('X', 3, 3, { stint: 2, compound: 'HARD' })]
    expect(compoundsUsed(stints, 'X')).toEqual(['SOFT', 'HARD'])
  })

  it('ritmo ignora 1ª volta, boxes e safety car', () => {
    const mine = [
      lap('X', 1, 1, { lapTime: 100 }),
      lap('X', 2, 2, { lapTime: 91 }),
      lap('X', 3, 3, { lapTime: 93 }),
      lap('X', 4, 4, { lapTime: 120, pitIn: true }),
      lap('X', 5, 5, { lapTime: 130, trackStatus: '14' }),
      lap('X', 6, 6, { lapTime: 92 }),
    ]
    expect(cleanPace(mine, 'X')).toBe(92)
  })

  it('soma o tempo no pit lane e as voltas das paradas', () => {
    const mine = [lap('X', 10, 10, { pitInTime: 1000 }), lap('X', 11, 11, { pitOutTime: 1022.4 })]
    expect(pitSummary(mine, 'X')).toEqual({ total: 22.4, laps: [10] })
  })
})

describe('duelo', () => {
  it('diferença de B para A ao fim de cada volta', () => {
    expect(duelSeries(laps, 'VER', 'NOR')).toEqual([
      [1, 0.5],
      [2, -0.2],
      [3, 0.639],
    ])
  })

  it('par mostrado: foco primeiro, depois os primeiros colocados', () => {
    expect(shownPair([], results)).toEqual(['VER', 'NOR'])
    expect(shownPair(['ALB'], results)).toEqual(['ALB', 'VER'])
    expect(shownPair(['NOR', 'VER'], results)).toEqual(['NOR', 'VER'])
  })
})
