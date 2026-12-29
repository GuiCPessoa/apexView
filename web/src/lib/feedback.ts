import type { Lang } from './i18n'
import { firebaseApp } from './firebase'

/**
 * Feedback dos visitantes (bug, sugestão ou outro), gravado na coleção `feedback` do Firestore.
 * Qualquer pessoa pode enviar, sem login; a leitura é só pelo console do Firebase.
 * Os limites abaixo precisam bater com os de firebase/firestore.rules. Ver docs/feedback.md.
 */
export type FeedbackKind = 'bug' | 'idea' | 'other'

export const MESSAGE_MIN = 5
export const MESSAGE_MAX = 1000
export const CONTACT_MAX = 120
const PAGE_MAX = 200
const SEND_TIMEOUT_MS = 10_000

export interface Feedback {
  kind: FeedbackKind
  message: string
  /** E-mail ou @ de quem enviou; vazio se não quiser resposta. */
  contact: string
  /** Hash da página em que a pessoa estava, para reproduzir o problema. */
  page: string
  lang: Lang
}

/** A mensagem tem caracteres suficientes? Conta como o Firestore (um emoji vale 1). */
export const messageLongEnough = (message: string): boolean => [...message.trim()].length >= MESSAGE_MIN

/** Apara e corta os campos nos limites aceitos pelas regras. */
export function buildFeedback(draft: Feedback): Feedback {
  return {
    kind: draft.kind,
    message: draft.message.trim().slice(0, MESSAGE_MAX),
    contact: draft.contact.trim().slice(0, CONTACT_MAX),
    page: draft.page.slice(0, PAGE_MAX),
    lang: draft.lang,
  }
}

/** Grava o feedback. Rejeita se o servidor recusar ou não responder a tempo (sem rede, por exemplo). */
export async function sendFeedback(feedback: Feedback): Promise<void> {
  const [app, sdk] = await Promise.all([firebaseApp(), import('@firebase/firestore')])
  const write = sdk.addDoc(sdk.collection(sdk.getFirestore(app), 'feedback'), {
    ...feedback,
    createdAt: sdk.serverTimestamp(),
  })
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), SEND_TIMEOUT_MS)
  })
  try {
    await Promise.race([write, timeout])
  } finally {
    clearTimeout(timer)
  }
}
