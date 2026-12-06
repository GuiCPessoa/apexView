import { describe, expect, it } from 'vitest'
import { toSignedUser } from './auth'
import { firebaseReady } from './firebase'

describe('login do Bolão', () => {
  it('guarda só uid, nome e foto de quem entrou', () => {
    expect(toSignedUser(null)).toBeNull()
    expect(toSignedUser({ uid: 'abc', displayName: 'Gui', photoURL: null })).toEqual({ uid: 'abc', name: 'Gui', photo: null })
  })

  it('sem chave ou sem appId o login fica desligado', () => {
    const base = { authDomain: 'x.firebaseapp.com', projectId: 'x' }
    expect(firebaseReady({ ...base, apiKey: '', appId: '' })).toBe(false)
    expect(firebaseReady({ ...base, apiKey: 'k', appId: '' })).toBe(false)
    expect(firebaseReady({ ...base, apiKey: 'k', appId: '1:2:web:3' })).toBe(true)
  })
})
