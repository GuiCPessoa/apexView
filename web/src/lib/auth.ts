import { useEffect, useState } from 'react'
import type { Auth, User } from '@firebase/auth'
import { firebaseApp, firebaseReady } from './firebase'
import { getLang } from './i18n'

/**
 * Login do Bolão: só com a conta Google (sem senha e sem limite no plano gratuito).
 * O link por e-mail ficou de fora: no plano Spark ele só manda 5 e-mails por dia.
 */

/** O que o site precisa saber de quem entrou. O e-mail não aparece para outros jogadores. */
export interface SignedUser {
  uid: string
  name: string | null
  photo: string | null
}

export const toSignedUser = (u: Pick<User, 'uid' | 'displayName' | 'photoURL'> | null): SignedUser | null =>
  u ? { uid: u.uid, name: u.displayName, photo: u.photoURL } : null

let authPromise: Promise<{ auth: Auth; sdk: typeof import('@firebase/auth') }> | null = null

function loadAuth() {
  authPromise ??= Promise.all([firebaseApp(), import('@firebase/auth')]).then(([app, sdk]) => ({
    auth: sdk.getAuth(app),
    sdk,
  }))
  return authPromise
}

/** Abre a janela do Google para escolher a conta. Resolve com quem entrou. */
export async function signInWithGoogle(): Promise<SignedUser | null> {
  const { auth, sdk } = await loadAuth()
  auth.languageCode = getLang() === 'en' ? 'en' : 'pt-BR'
  const provider = new sdk.GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const cred = await sdk.signInWithPopup(auth, provider)
  return toSignedUser(cred.user)
}

export async function signOutUser(): Promise<void> {
  const { auth, sdk } = await loadAuth()
  await sdk.signOut(auth)
}

/** Quem está logado agora. `ready` fica falso até o Firebase responder (evita piscar o botão Entrar). */
export function useSignedUser(): { user: SignedUser | null; ready: boolean } {
  const [state, setState] = useState<{ user: SignedUser | null; ready: boolean }>({
    user: null,
    ready: !firebaseReady(),
  })

  useEffect(() => {
    if (!firebaseReady()) return
    let off: (() => void) | null = null
    let stopped = false
    loadAuth()
      .then(({ auth, sdk }) => {
        if (stopped) return
        off = sdk.onAuthStateChanged(auth, (u) => setState({ user: toSignedUser(u), ready: true }))
      })
      .catch(() => setState({ user: null, ready: true }))
    return () => {
      stopped = true
      off?.()
    }
  }, [])

  return state
}
