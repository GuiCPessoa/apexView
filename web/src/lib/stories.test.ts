import { afterEach, describe, expect, it } from 'vitest'
import type { DriverResult, Lap } from '../types/data'
import { setLang } from './i18n'
import {
  brakeRuns,
  cornerLabels,
  duelLines,
  sectorsData,
  storyEvent,
  storyFile,
  storyGap,
  storyTime,
  storyTrace,
  timesRows,
} from './stories'
import type { Comparison } from './telemetry'

afterEach(() => setLang('pt'))

function lap(p: Partial<Lap> & { driver: string; lap: number }): Lap {
  return {
    lapTime: null,
    sector1: null,
    sector2: null,
    sector3: null,
    position: null,
    compound: 'SOFT',
    stint: 1,
    tyreLife: 1,
    freshTyre: true,
    trackStatus: '1',
    pitIn: false,
    pitOut: false,
    startTime: null,
    endTime: null,
    pitInTime: null,
    pitOutTime: null,
    personalBest: false,
    deleted: null,
    speedTrap: null,
    segment: null,
    ...p,
  }
}

const result = (driver: string, extra: Partial<DriverResult> = {}): DriverResult =>
  ({ driver, fullName: `Piloto ${driver}`, team: 'Equipe', teamColor: '#123456', number: '1', position: null, q1: null, q2: null, q3: null, ...extra }) as DriverResult

const LAPS = [
  lap({ driver: 'NOR', lap: 1, lapTime: 85.0, sector1: 17.4, sector2: 36.2, sector3: 31.4, speedTrap: 304 }),
  lap({ driver: 'NOR', lap: 2, lapTime: 84.9, sector1: 17.38, sector2: 36.12, sector3: 31.4, speedTrap: 300, compound: 'MEDIUM' }),
  lap({ driver: 'RUS', lap: 1, lapTime: 85.06, sector1: 17.31, sector2: 36.22, sector3: 31.53, speedTrap: 308 }),
  lap({ driver: 'RUS', lap: 2, lapTime: 84.5, sector1: 17.0, sector2: 36.0, sector3: 31.5, deleted: true }), // anulada
  lap({ driver: 'VER', lap: 1 }), // sem tempo
]
const RESULTS = [result('NOR', { teamColor: '#F47600' }), result('RUS', { teamColor: '#00D7B6' }), result('VER')]

describe('textos dos stories', () => {
  it('decimal no idioma do site', () => {
    expect(storyTime(84.902)).toBe('1:24,902')
    expect(storyGap(0.16)).toBe('+0,160')
    expect(storyGap(0)).toBe('')
    expect(storyEvent('Abu Dhabi Grand Prix')).toBe('GP Abu Dhabi')
    setLang('en')
    expect(storyTime(84.902)).toBe('1:24.902')
    expect(storyEvent('Abu Dhabi Grand Prix')).toBe('Abu Dhabi GP')
  })

  it('nome do arquivo', () => {
    expect(storyFile(2026, 23, 'FP3', 'tempos')).toBe('apexview-2026-r23-fp3-tempos.png')
  })
})

describe('Tempos e Classificação', () => {
  it('treino: ordem pela melhor volta válida, sem quem não marcou tempo', () => {
    const rows = timesRows('practice', RESULTS, LAPS)
    expect(rows.map((r) => [r.pos, r.driver, r.time, r.compound, r.laps])).toEqual([
      [1, 'NOR', 84.9, 'MEDIUM', 2],
      [2, 'RUS', 85.06, 'SOFT', 2],
    ])
    expect(rows[1].gap).toBeCloseTo(0.16)
    expect(rows[0].color).toBe('#F47600')
  })

  it('classificação: ordem oficial e tempo do último Q disputado', () => {
    const results = [
      result('NOR', { position: 2, q1: 85.5, q2: 85.2, q3: 84.95 }),
      result('RUS', { position: 1, q1: 85.4, q2: 85.1, q3: 84.9 }),
      result('VER', { position: 3, q1: 85.6, q2: 85.3 }),
    ]
    const rows = timesRows('quali', results, LAPS)
    expect(rows.map((r) => [r.pos, r.driver, r.time, r.gap])).toEqual([
      [1, 'RUS', 84.9, 0],
      [2, 'NOR', 84.95, 0.05],
      [3, 'VER', 85.3, 0.4],
    ])
  })
})

describe('Melhores voltas e setores', () => {
  it('melhor setor de cada um, o melhor da sessão e a volta ideal', () => {
    const s = sectorsData(RESULTS, LAPS)
    expect(s.rows.map((r) => [r.driver, r.sectors])).toEqual([
      ['NOR', [17.38, 36.12, 31.4]],
      ['RUS', [17.31, 36.22, 31.53]],
    ])
    expect(s.sessionBest).toEqual([17.31, 36.12, 31.4])
    expect(s.ideal).toBeCloseTo(84.83)
    expect(s.fastest).toBe(84.9)
  })
})

describe('Duelo na melhor volta', () => {
  it('mesmas linhas do cartão, com quem leva cada uma', () => {
    const lines = duelLines(LAPS, 'NOR', 'RUS')
    expect(lines.map((l) => [l.kind, l.a, l.b, l.win])).toEqual([
      ['time', 84.9, 85.06, 'a'],
      ['sector', 17.38, 17.31, 'b'],
      ['sector', 36.12, 36.22, 'a'],
      ['sector', 31.4, 31.53, 'a'],
      ['speed', 304, 308, 'b'],
      ['count', 2, 2, null],
    ])
  })
})

describe('Telemetria', () => {
  it('reduz a comparação mantendo o último ponto', () => {
    const n = 11
    const ch = { t: [], speed: [...Array(n).keys()], throttle: Array(n).fill(100), brake: Array(n).fill(0), gear: Array(n).fill(8), drs: Array(n).fill(0) }
    const c: Comparison = { d: [...Array(n).keys()].map((i) => i * 5), a: ch, b: ch, delta: Array(n).fill(0.1) }
    const tr = storyTrace(c, 4)
    expect(tr.d).toEqual([0, 15, 30, 45, 50])
    expect(tr.length).toBe(50)
    expect(tr.a.speed).toEqual([0, 3, 6, 9, 10])
    expect(storyTrace({ ...c, b: null, delta: null }).b).toBeNull()
  })

  it('trechos de freio', () => {
    expect(brakeRuns([0, 1, 1, 0, 0, 1, 0, 1])).toEqual([
      [1, 2],
      [5, 5],
      [7, 7],
    ])
    expect(brakeRuns([0, 0])).toEqual([])
  })

  it('número da curva só quando não encosta no anterior', () => {
    const corners = [10, 15, 100].map((distance, i) => ({ number: i + 1, letter: i === 1 ? 'A' : null, x: 0, y: 0, angle: 0, distance }))
    expect(cornerLabels(corners, (d) => d, 34).map((c) => [c.label, c.show])).toEqual([
      ['1', true],
      ['2A', false],
      ['3', true],
    ])
  })
})
