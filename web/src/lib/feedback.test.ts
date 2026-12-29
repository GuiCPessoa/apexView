import { describe, expect, it } from 'vitest'
import { CONTACT_MAX, MESSAGE_MAX, buildFeedback, messageLongEnough, type Feedback } from './feedback'

const draft: Feedback = { kind: 'bug', message: '  o mapa sumiu  ', contact: ' a@b.com ', page: '#/sessao', lang: 'pt' }

describe('feedback', () => {
  it('exige ao menos 5 caracteres, sem contar espaços nas pontas', () => {
    expect(messageLongEnough('    oi    ')).toBe(false)
    expect(messageLongEnough('bug!!')).toBe(true)
  })

  it('conta um emoji como 1 caractere, como as regras do Firestore', () => {
    expect(messageLongEnough('👍👍👍')).toBe(false)
  })

  it('apara os campos', () => {
    expect(buildFeedback(draft)).toEqual({ ...draft, message: 'o mapa sumiu', contact: 'a@b.com' })
  })

  it('corta nos limites', () => {
    const long = buildFeedback({ ...draft, message: 'x'.repeat(2000), contact: 'y'.repeat(500), page: 'z'.repeat(500) })
    expect(long.message).toHaveLength(MESSAGE_MAX)
    expect(long.contact).toHaveLength(CONTACT_MAX)
    expect(long.page).toHaveLength(200)
  })
})
