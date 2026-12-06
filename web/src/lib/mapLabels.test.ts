import { describe, expect, it } from 'vitest'
import { labelRect, placeLabels, type LabelItem } from './mapLabels'

const item = (id: string, x: number, y: number, keep = false): LabelItem => ({ id, x, y, r: 5, w: 30, h: 12, keep })

describe('rótulos do mapa', () => {
  it('sozinho, vai para a direita, acima do carro', () => {
    expect(placeLabels([item('VER', 0, 0)]).get('VER')).toBe(0)
  })

  it('carros colados: o segundo rótulo muda de canto', () => {
    const out = placeLabels([item('VER', 0, 0), item('NOR', 4, 2)])
    expect(out.get('VER')).toBe(0)
    expect(out.get('NOR')).not.toBe(0)
    expect(out.get('NOR')).not.toBeNull()
  })

  it('sem canto livre, esconde o menos importante, mas nunca o piloto em foco', () => {
    // o piloto em foco escolhe primeiro; seis carros no mesmo ponto não têm canto para todos
    const pack = [item('FOC', 0.5, 0.5, true), ...[1, 2, 3, 4, 5].map((i) => item(`P${i}`, i % 2, i % 3))]
    const out = placeLabels(pack)
    expect(out.get('P1')).not.toBeNull()
    expect([...out.values()].filter((c) => c == null).length).toBeGreaterThan(0)
    expect(out.get('FOC')).not.toBeNull()
  })

  it('mantém o canto anterior enquanto ele couber (não fica pulando)', () => {
    const prev = new Map([['VER', 3 as const]])
    expect(placeLabels([item('VER', 0, 0)], prev).get('VER')).toBe(3)
  })

  it('caixa do rótulo à esquerda termina antes do carro', () => {
    const r = labelRect(item('VER', 100, 100), 2)
    expect(r.x1).toBeLessThan(100)
  })
})
