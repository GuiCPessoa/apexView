import { describe, expect, it } from 'vitest'
import type { H2HFile, H2HRace, Standings } from '../types/data'
import {
  better,
  deltaE,
  divergingTop,
  driverDuel,
  inkOn,
  lastSeen,
  median,
  pairsOf,
  PARTNER,
  PARTNER_ALT,
  pointsByRound,
  qualiGap,
  roundPoints,
  sideColors,
  teamDuel,
  teamKey,
  teamsInOrder,
  tugShare,
} from './h2h'

const race = (pos: number, team: string, extra: Partial<H2HRace> = {}): H2HRace => ({
  pos,
  grid: pos,
  status: 'Finished',
  points: 0,
  team,
  teamColor: team === 'Mercedes' ? '#00D7B6' : '#ED1131',
  name: null,
  number: null,
  ...extra,
})

const FILE: H2HFile = {
  schemaVersion: 1,
  year: 2026,
  rounds: [
    {
      round: 1,
      eventName: 'Australian Grand Prix',
      race: {
        RUS: race(1, 'Mercedes', { grid: 2, points: 25 }),
        ANT: race(2, 'Mercedes', { grid: 1, points: 18 }),
        LEC: race(3, 'Ferrari', { points: 15 }),
        HAM: race(15, 'Ferrari', { status: 'Retired', grid: 5 }),
      },
      quali: {
        ANT: { pos: 1, q1: 80, q2: 79.5, q3: 78.8 },
        RUS: { pos: 2, q1: 80.2, q2: 79.4, q3: 79.0 },
        LEC: { pos: 3, q1: 80.5, q2: 79.8, q3: null },
        HAM: { pos: 5, q1: 80.6, q2: 79.9, q3: null },
      },
      pace: { RUS: 83.0, ANT: 83.2, LEC: 83.5 },
    },
    {
      round: 2,
      eventName: 'Chinese Grand Prix',
      race: {
        ANT: race(1, 'Mercedes', { grid: 3, points: 25 }),
        RUS: race(4, 'Mercedes', { grid: 1, points: 12 }),
        LEC: race(2, 'Ferrari', { points: 18 }),
        BEA: race(3, 'Ferrari', { points: 15 }), // outro companheiro
      },
      quali: { ANT: { pos: 3, q1: 90, q2: null, q3: null }, RUS: { pos: 1, q1: 90.3, q2: null, q3: null } },
      pace: { RUS: 95.0, ANT: 94.6 },
    },
  ],
}

describe('helpers', () => {
  it('median e qualiGap no último Q em comum', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([1, 2, 3, 4])).toBe(2.5)
    expect(median([])).toBeNull()
    expect(qualiGap({ pos: 1, q1: 80, q2: 79, q3: 78 }, { pos: 2, q1: 80, q2: 79.2, q3: null })).toEqual({ gap: -0.2, seg: 'Q2' })
    expect(qualiGap({ pos: 1, q1: null, q2: null, q3: null }, { pos: 2, q1: 80, q2: null, q3: null })).toBeNull()
  })

  it('chave das equipes', () => {
    expect(teamKey('Red Bull Racing')).toBe('redbull')
    expect(teamKey('Racing Bulls')).toBe('racingbulls')
    expect(teamKey('Equipe Nova')).toBe('equipenova')
  })
})

describe('driverDuel', () => {
  const pts = { ANT: { 1: 18, 2: 25 + 8 }, RUS: { 1: 25, 2: 12 } } // sprint na rodada 2
  const d = driverDuel(FILE, 'ANT', 'RUS', pts)

  it('compara só os GPs em comum e conta quem ficou na frente', () => {
    expect(d.rows.map((r) => r.round)).toEqual([1, 2])
    expect(d.rows.map((r) => [r.q, r.r])).toEqual([
      ['a', 'b'],
      ['b', 'a'],
    ])
    const [q, r, p] = d.stats
    expect([q.a, q.b, r.a, r.b]).toEqual([1, 1, 1, 1])
    expect([p.a, p.b]).toEqual([51, 37]) // pontos com sprint
  })

  it('diferença de classificação e de ritmo (negativo = A mais rápido)', () => {
    expect(d.rows[0].qgap).toEqual({ gap: -0.2, seg: 'Q3' })
    expect(d.rows[1].qgap).toEqual({ gap: -0.3, seg: 'Q1' })
    expect(d.qgap).toBeCloseTo(-0.25)
    expect(d.rows.map((r) => r.pace)).toEqual([0.2, -0.4])
    expect(d.paceN).toBe(2)
  })

  it('abandono conta e o finisher fica na frente', () => {
    const f = driverDuel(FILE, 'LEC', 'HAM')
    expect(f.rows).toHaveLength(1)
    expect(f.rows[0].r).toBe('a')
    expect(f.rows[0].dnfB).toBe(true)
    const abandonos = f.stats.find((s) => s.key === 'Abandonos')!
    expect([abandonos.a, abandonos.b]).toEqual([0, 1])
    const chegada = f.stats.find((s) => s.key === 'Chegada média')!
    expect(chegada.b).toBeNull()
    const ganhas = f.stats.find((s) => s.key === 'Posições ganhas')!
    expect(ganhas.a).toBe(0)
  })
})

describe('teamDuel e duplas', () => {
  it('melhor carro de cada equipe por GP', () => {
    const t = teamDuel(FILE, 'Mercedes', 'Ferrari')
    expect(t.rows.map((r) => [r.q, r.r])).toEqual([
      ['a', 'a'],
      [null, 'a'], // a Ferrari não tem classificação na rodada 2
    ])
    expect(t.rows[0].ta.bestQ).toBe(1)
    expect(t.rows[0].tb.dnf).toBe(1)
    expect(t.rows[1].tb.both).toBe(true)
    expect(t.rows[1].grid).toBeNull() // sem classificação da Ferrari
    const wins = t.stats.find((s) => s.key === 'Vitórias')!
    expect([wins.a, wins.b]).toEqual([2, 0])
  })

  it('duplas da equipe, mais frequente primeiro e com mais pontos à esquerda', () => {
    expect(pairsOf(FILE, 'Ferrari', { LEC: 300, HAM: 200, BEA: 50 })).toEqual([
      { a: 'LEC', b: 'HAM', rounds: 1 },
      { a: 'LEC', b: 'BEA', rounds: 1 },
    ])
    expect(pairsOf(FILE, 'Mercedes', { RUS: 10, ANT: 20 })).toEqual([{ a: 'ANT', b: 'RUS', rounds: 2 }])
  })

  it('ordem das equipes segue os construtores', () => {
    const constructors = [
      { position: 1, constructorId: 'ferrari' },
      { position: 2, constructorId: 'mercedes' },
    ] as Standings['constructors']
    expect(teamsInOrder(FILE, constructors)).toEqual(['Ferrari', 'Mercedes'])
  })

  it('pontos por rodada a partir do acumulado', () => {
    const s = { history: { rounds: [1, 2], points: { ANT: [18, 51] } } } as unknown as Standings
    expect(pointsByRound(s)).toEqual({ ANT: { 1: 18, 2: 33 } })
    expect(pointsByRound(null)).toEqual({})
  })
})

describe('placar', () => {
  it('quem leva a melhor e a barra', () => {
    expect(better({ key: 'x', a: 3, b: 1 })).toBe('a')
    expect(better({ key: 'x', a: 3, b: 1, lower: true })).toBe('b')
    expect(better({ key: 'x', a: 1, b: 1 })).toBeNull()
    expect(tugShare({ key: 'x', a: 3, b: 1 })).toBe(0.75)
    expect(tugShare({ key: 'x', a: 3, b: 1, lower: true })).toBe(0.25)
    expect(tugShare({ key: 'x', a: 0, b: 0 })).toBe(0.5)
    const s = tugShare({ key: 'x', a: 1.5, b: -0.5, format: 'signed1' })
    expect(s).toBeGreaterThan(0.5)
    expect(s).toBeLessThan(1)
  })
})

describe('cores', () => {
  it('companheiros: B fica amarelo; McLaren: branco; equipes diferentes mantêm a cor', () => {
    expect(sideColors('#00D7B6', '#00D7B6')).toEqual(['#00D7B6', PARTNER])
    expect(sideColors('#F47600', '#F47600')).toEqual(['#F47600', PARTNER_ALT])
    expect(sideColors('#ED1131', '#F50537')).toEqual(['#ED1131', PARTNER]) // Ferrari x Audi
    expect(sideColors('#00D7B6', '#ED1131')).toEqual(['#00D7B6', '#ED1131'])
  })

  it('a cor amarela passa no limite de distinção para todas as equipes de 2026', () => {
    for (const c of ['#00D7B6', '#ED1131', '#4781D7', '#9C9FA2', '#6C98FF', '#F50537', '#00A1E8', '#1868DB', '#909090', '#229971']) {
      const [, b] = sideColors(c, c)
      expect(deltaE(c, b)).toBeGreaterThanOrEqual(15)
    }
  })

  it('tinta sobre a cor', () => {
    expect(inkOn('#00D7B6')).toBe('#0a0a0c')
    expect(inkOn('#1868DB')).toBe('#ffffff')
  })

  it('escala robusta dos gráficos divergentes', () => {
    expect(divergingTop([0.1, 0.2, 0.15, 0.18, 0.12, 0.2, 0.16, 0.11, 0.19, 0.14, 2.5], 1.2)).toEqual({ top: 0.3, step: 0.1 }) // o GP fora da curva não manda na escala
    expect(divergingTop([0.1, 0.2, 0.15, 2.5], 1.2)).toEqual({ top: 1.5, step: 0.5 }) // poucos GPs: limitado pelo teto
    expect(divergingTop([0.05, 0.1, -0.08], 1.2)).toEqual({ top: 0.15, step: 0.05 })
    expect(divergingTop([3, -6, 2], 20, true)).toEqual({ top: 8, step: 2 })
    expect(divergingTop([], 1)).toEqual({ top: 1, step: 0.5 })
  })
})

describe('fim de semana em andamento (só a classificação exportada)', () => {
  const merc = { team: 'Mercedes', teamColor: '#00D7B6', name: null, number: null }
  const LIVE: H2HFile = {
    ...FILE,
    rounds: [
      ...FILE.rounds,
      {
        round: 3,
        eventName: 'Japanese Grand Prix',
        race: {},
        quali: {
          RUS: { pos: 1, q1: 90, q2: 89.5, q3: 89.0, ...merc },
          ANT: { pos: 2, q1: 90.1, q2: 89.6, q3: 89.2, ...merc },
          LEC: { pos: 3, q1: 90.3, q2: 89.8, q3: 89.4, team: 'Ferrari', teamColor: '#ED1131', name: null, number: null },
        },
        sprint: { ANT: { pos: 1, points: 8 }, RUS: { pos: 2, points: 7 } },
        pace: {},
      },
    ],
  }

  it('a classificação do sábado já conta; a corrida fica pendente', () => {
    const d = driverDuel(LIVE, 'ANT', 'RUS')
    expect(d.rows.map((r) => [r.round, r.raced, r.q, r.r])).toEqual([
      [1, true, 'a', 'b'],
      [2, true, 'b', 'a'],
      [3, false, 'b', null],
    ])
    const [q, r, p] = d.stats
    expect([q.a, q.b, r.a, r.b]).toEqual([1, 2, 1, 1])
    expect(d.rows[2].qgap).toEqual({ gap: 0.2, seg: 'Q3' })
    expect([p.a, p.b]).toEqual([18 + 25 + 8, 25 + 12 + 7]) // pontos da sprint entram sem esperar o Jolpica
    expect(d.stats.find((s) => s.key === 'Abandonos' || s.key === 'Retirements')?.a).toBe(0)
  })

  it('pontos da rodada: o campeonato quando já fechou, senão os resultados exportados', () => {
    const live = LIVE.rounds[2]
    expect(roundPoints(live, 'ANT')).toBe(8)
    expect(roundPoints(live, 'ANT', { ANT: { 3: 9 } })).toBe(9)
    expect(roundPoints(FILE.rounds[0], 'RUS')).toBe(25)
    expect(roundPoints(live, 'VER')).toBe(0)
  })

  it('equipes e pilotos vêm da classificação antes da corrida', () => {
    const t = teamDuel(LIVE, 'Mercedes', 'Ferrari')
    expect(t.rows.map((r) => [r.round, r.raced, r.q, r.r])).toEqual([
      [1, true, 'a', 'a'],
      [2, true, null, 'a'], // a Ferrari não tem classificação na rodada 2 do exemplo
      [3, false, 'a', null],
    ])
    expect(t.rows[2].ta.drivers.sort()).toEqual(['ANT', 'RUS'])
    expect(t.rows[2].ta.both).toBe(false)
    expect(lastSeen(LIVE).RUS.team).toBe('Mercedes')
    expect(pairsOf(LIVE, 'Mercedes')[0].rounds).toBe(3)
  })

  it('arquivo antigo, sem equipe na classificação: rodada sem corrida não quebra nada', () => {
    const OLD: H2HFile = { ...FILE, rounds: [...FILE.rounds, { round: 3, eventName: 'Japanese Grand Prix', race: {}, quali: { RUS: { pos: 1, q1: 90, q2: null, q3: null } }, pace: {} }] }
    expect(driverDuel(OLD, 'ANT', 'RUS').rows.map((r) => r.round)).toEqual([1, 2])
    expect(teamDuel(OLD, 'Mercedes', 'Ferrari').rows.map((r) => r.round)).toEqual([1, 2])
  })
})
