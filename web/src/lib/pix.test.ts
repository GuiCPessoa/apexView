import { describe, expect, it } from 'vitest'
import { crc16, pixPayload } from './pix'

/** Lê os campos ID+tamanho+valor de um trecho do código (sem recursão). */
function fields(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  let i = 0
  while (i < text.length) {
    const id = text.slice(i, i + 2)
    const len = Number(text.slice(i + 2, i + 4))
    out[id] = text.slice(i + 4, i + 4 + len)
    i += 4 + len
  }
  return out
}

describe('pixPayload', () => {
  it('CRC-16/CCITT-FALSE confere com o vetor de teste padrão', () => {
    expect(crc16('123456789')).toBe('29B1')
  })

  it('monta o código com os campos obrigatórios e CRC válido', () => {
    const code = pixPayload({ key: 'a1b2c3d4-0000-4000-8000-000000000000', name: 'Gui Pessoa', city: 'Sao Paulo' })
    const body = code.slice(0, -4)
    expect(code.slice(-4)).toBe(crc16(body))
    const top = fields(body)
    expect(top['00']).toBe('01')
    expect(top['53']).toBe('986')
    expect(top['58']).toBe('BR')
    expect(top['59']).toBe('GUI PESSOA')
    expect(top['60']).toBe('SAO PAULO')
    expect(body.endsWith('6304')).toBe(true)
    const account = fields(top['26'])
    expect(account['00']).toBe('br.gov.bcb.pix')
    expect(account['01']).toBe('a1b2c3d4-0000-4000-8000-000000000000')
  })

  it('termina com o campo do CRC (6304 + 4 dígitos hexadecimais)', () => {
    const code = pixPayload({ key: 'chave@exemplo.com', name: 'Teste', city: 'Recife' })
    expect(code).toMatch(/6304[0-9A-F]{4}$/)
  })

  it('corta nome e cidade nos limites e tira acentos', () => {
    const code = pixPayload({
      key: 'k',
      name: 'Ação e Relação Muito Longa Nome',
      city: 'São Sebastião do Paraíso',
    })
    const top = fields(code.slice(0, -4))
    expect(top['59']).toBe('ACAO E RELACAO MUITO LONG')
    expect(top['59'].length).toBeLessThanOrEqual(25)
    expect(top['60']).toBe('SAO SEBASTIAO D')
  })

  it('inclui a descrição só quando preenchida', () => {
    const with_ = fields(pixPayload({ key: 'k', name: 'N', city: 'C', description: 'Apoio ao apexView' }).slice(0, -4))
    expect(fields(with_['26'])['02']).toBe('APOIO AO APEXVIEW')
    const without = fields(pixPayload({ key: 'k', name: 'N', city: 'C' }).slice(0, -4))
    expect(fields(without['26'])['02']).toBeUndefined()
  })
})
