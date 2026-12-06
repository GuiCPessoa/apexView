import { describe, expect, it } from 'vitest'
import {
  MAX_PER_RACE,
  countdown,
  currentRace,
  earned,
  emptyPick,
  moveSlot,
  nextTier,
  nickProblem,
  normalizePick,
  pickComplete,
  pickFilled,
  scorePick,
  shortName,
  slotPoints,
  suggestNick,
  tierOf,
  toggleDriver,
  type Race,
  type RaceResult,
} from './bolao'
import { parseRoute, routeHref } from './route'

const TOP10 = ['ANT', 'RUS', 'VER', 'HAD', 'LEC', 'HAM', 'NOR', 'PIA', 'ALO', 'STR']
const RESULT: RaceResult = { top10: TOP10, pole: 'ANT', fl: 'VER', sc: true, dnf: 2, teamPoints: { mercedes: 43 }, teamWinners: ['mercedes'] }

describe('pontuação (igual à do robô, pipeline/bolao.py)', () => {
  it('palpite perfeito vale o máximo: 88', () => {
    const r = scorePick({ top10: TOP10, sc: true, dnf: 2, pole: 'ANT', fl: 'VER', team: 'mercedes' }, RESULT)
    expect(MAX_PER_RACE).toBe(88)
    expect(r.total).toBe(88)
  })

  it('conta cada regra, como no teste do robô', () => {
    const pick = { top10: ['RUS', 'ANT', 'LEC', null, null, null, null, null, null, 'VER'], sc: false, dnf: 3, pole: 'RUS', fl: 'VER', team: 'ferrari' }
    const r = scorePick(pick, RESULT)
    expect(Object.fromEntries(r.rows.map((x) => [x.key, x.got]))).toEqual({ podium: 10, order: 0, top10: 8, sc: 0, pole: 0, fl: 3, dnf: 0, team: 0 })
    expect(r.total).toBe(21)
  })

  it('abandonos: "3+" acerta 3 ou mais', () => {
    expect(scorePick({ ...emptyPick(), dnf: 3 }, { ...RESULT, dnf: 5 }).total).toBe(3)
    expect(scorePick({ ...emptyPick(), dnf: 2 }, { ...RESULT, dnf: 5 }).total).toBe(0)
  })

  it('safety car sem dado na sessão não vale para ninguém', () => {
    expect(scorePick({ ...emptyPick(), sc: true }, { ...RESULT, sc: null }).total).toBe(0)
  })

  it('pontos por posição na comparação', () => {
    expect(slotPoints('ANT', 0, TOP10)).toEqual({ pts: 13, kind: 'hit' })
    expect(slotPoints('RUS', 0, TOP10)).toEqual({ pts: 7, kind: 'near' })
    expect(slotPoints('HAD', 5, TOP10)).toEqual({ pts: 2, kind: 'near' })
    expect(slotPoints('GAS', 9, TOP10)).toEqual({ pts: 0, kind: 'miss' })
  })
})

describe('capacetes', () => {
  it('nível pela pontuação da conta', () => {
    expect(tierOf(0).key).toBe('bronze')
    expect(tierOf(399).key).toBe('bronze')
    expect(tierOf(400).key).toBe('prata')
    expect(tierOf(9999).key).toBe('campeao')
    expect(nextTier(1000)?.key).toBe('platina')
    expect(nextTier(4000)).toBeNull()
  })

  it('especiais conquistados pela meta de cada um', () => {
    expect(earned({ lenda: 20, podio: 1, pole: 10, zebra: 2 })).toEqual(['podio', 'pole'])
    expect(earned(undefined)).toEqual([])
  })
})

describe('palpite', () => {
  it('toque no grid: entra na vaga marcada ou na primeira vazia; tocar de novo tira', () => {
    let top = emptyPick().top10
    let r = toggleDriver(top, null, 'VER')!
    expect(r.top10[0]).toBe('VER')
    r = toggleDriver(r.top10, 4, 'NOR')!
    expect(r.top10[4]).toBe('NOR')
    r = toggleDriver(r.top10, null, 'VER')!
    expect(r.top10[0]).toBeNull()
    expect(r.target).toBe(0)
    top = Array(10).fill('X')
    expect(toggleDriver(top, null, 'VER')).toBeNull()
  })

  it('sobe e desce posições', () => {
    expect(moveSlot(['A', 'B', 'C'], 1, -1)).toEqual(['B', 'A', 'C'])
    expect(moveSlot(['A', 'B', 'C'], 2, 1)).toEqual(['A', 'B', 'C'])
  })

  it('completo com as 10 posições; progresso conta as perguntas', () => {
    const p = { ...emptyPick(), top10: TOP10, sc: false, team: 'mercedes' }
    expect(pickComplete(p)).toBe(true)
    expect(pickFilled(p)).toBe(12)
    expect(pickComplete(emptyPick())).toBe(false)
  })

  it('palpite do banco é normalizado', () => {
    expect(normalizePick({ top10: ['VER'], dnf: 7 } as never)).toEqual({ ...emptyPick(), top10: ['VER', ...Array(9).fill(null)], dnf: 3 })
    expect(normalizePick(null)).toEqual(emptyPick())
  })
})

describe('corrida da vez', () => {
  const race = (id: string, lockAt: number) => ({ id, lockAt }) as Race
  it('a próxima aberta; sem nenhuma, a última que fechou', () => {
    const races = [race('a', 100), race('b', 300), race('c', 200)]
    expect(currentRace(races, 150)?.id).toBe('c')
    expect(currentRace(races, 400)?.id).toBe('b')
    expect(currentRace([], 0)).toBeNull()
  })

  it('contagem regressiva', () => {
    expect(countdown(((2 * 24 + 4) * 3600 + 9 * 60 + 7) * 1000)).toBe('2d 04h 09m 07s')
    expect(countdown(-5)).toBe('0d 00h 00m 00s')
  })

  it('nome curto do GP', () => {
    expect(shortName('Abu Dhabi Grand Prix')).toBe('Abu Dhabi')
    expect(shortName('Las Vegas Grand Prix')).toBe('Las Vegas')
  })
})

describe('perfil', () => {
  it('apelido: 3 a 20 letras, números, ponto e _', () => {
    expect(nickProblem('gui_f1')).toBeNull()
    expect(nickProblem('gu')).not.toBeNull()
    expect(nickProblem('joão')).not.toBeNull()
    expect(nickProblem('')).not.toBeNull()
  })

  it('sugere o apelido pelo nome da conta', () => {
    expect(suggestNick('João Silva')).toBe('joao')
    expect(suggestNick('Al')).toBe('')
    expect(suggestNick(null)).toBe('')
  })
})

describe('rotas do Bolão', () => {
  it('lê e escreve as abas', () => {
    expect(parseRoute('#/bolao')).toEqual({ view: 'bolao', tab: 'palpite' })
    expect(parseRoute('#/bolao/ranking')).toEqual({ view: 'bolao', tab: 'ranking' })
    expect(parseRoute('#/bolao/xyz')).toEqual({ view: 'bolao', tab: 'palpite' })
    expect(routeHref({ view: 'bolao', tab: 'palpite' })).toBe('#/bolao')
    expect(routeHref({ view: 'bolao', tab: 'carreira' })).toBe('#/bolao/carreira')
  })
})
