import type { FirebaseApp } from '@firebase/app'

/**
 * Configuração web do projeto Firebase "apexView" (plano gratuito Spark), usada pelo login do
 * Bolão e pelo Firestore. Ela é pública por natureza: vai no JavaScript de qualquer site que usa
 * Firebase. Quem protege os dados são as regras em firebase/firestore.rules e a lista de domínios
 * autorizados do Authentication. Cada valor pode ser trocado por uma variável VITE_FIREBASE_*.
 */
export const FIREBASE_CONFIG = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? 'AIzaSyBvuMCMGvMQlfoWtfx_aA0LzBkyPnTvk4k',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? 'apexview-6bf6f.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? 'apexview-6bf6f',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '1:158564728909:web:87306b378c2630dc00dc04',
}

/** Sem chave ou sem appId, o login fica desligado (o site segue funcionando sem ele). */
export const firebaseReady = (config = FIREBASE_CONFIG): boolean => Boolean(config.apiKey && config.appId)

let appPromise: Promise<FirebaseApp> | null = null

/**
 * App padrão do Firebase, criado na primeira vez que alguém precisa dele. O SDK é baixado só
 * nessa hora, fora do carregamento inicial do site. O contador de online usa outro app ("presence").
 */
export function firebaseApp(): Promise<FirebaseApp> {
  if (!firebaseReady()) return Promise.reject(new Error('Firebase sem configuração'))
  appPromise ??= import('@firebase/app').then(({ initializeApp, getApps }) =>
    getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(FIREBASE_CONFIG),
  )
  return appPromise
}
