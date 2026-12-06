import { useEffect, useState } from 'react'
import type { Firestore } from '@firebase/firestore'
import type { Career, ChampPick, Pick, Profile, Race, RoundScore, Season, SeasonTable } from './bolao'
import { firebaseApp } from './firebase'

/**
 * Acesso ao Firestore do Bolão. O SDK só é baixado quando alguém abre a tela. Quem grava
 * corridas, resultados e pontos é o robô (pipeline/bolao.py); daqui só saem o perfil, o apelido
 * e os palpites, nos formatos que as regras (firebase/firestore.rules) aceitam.
 */

type Sdk = typeof import('@firebase/firestore')
let dbPromise: Promise<{ db: Firestore; sdk: Sdk }> | null = null

function load() {
  dbPromise ??= Promise.all([firebaseApp(), import('@firebase/firestore')]).then(([app, sdk]) => ({ db: sdk.getFirestore(app), sdk }))
  return dbPromise
}

/** Timestamp do Firestore (ou texto ISO) em ms. */
export function toMs(v: unknown): number {
  if (v == null) return 0
  if (typeof v === 'number') return v
  if (typeof v === 'string') return Date.parse(v)
  if (typeof v === 'object' && 'toMillis' in v && typeof (v as { toMillis: unknown }).toMillis === 'function') return (v as { toMillis(): number }).toMillis()
  return 0
}

async function read<T>(path: string): Promise<T | null> {
  const { db, sdk } = await load()
  const snap = await sdk.getDoc(sdk.doc(db, path))
  return snap.exists() ? (snap.data() as T) : null
}

/** Qual temporada o Bolão mostra: o ano ("2027") ou "teste". */
export async function getScope(): Promise<{ scope: string; test: boolean } | null> {
  const meta = await read<{ scope: string; test: boolean }>('scores/meta')
  return meta ? { scope: String(meta.scope), test: !!meta.test } : null
}

/** Corridas da temporada (no máximo umas 24 leituras). */
export async function getRaces(scope: string): Promise<Race[]> {
  const { db, sdk } = await load()
  const snap = await sdk.getDocs(sdk.query(sdk.collection(db, 'races'), sdk.where('season', '==', scope)))
  return snap.docs
    .map((d) => {
      const x = d.data()
      return { ...x, id: d.id, lockAt: toMs(x.lockAt), raceAt: toMs(x.raceAt) } as Race
    })
    .sort((a, b) => a.lockAt - b.lockAt)
}

export const getPick = (raceId: string, uid: string) => read<Pick>(`races/${raceId}/picks/${uid}`)

export async function savePick(raceId: string, uid: string, pick: Pick): Promise<void> {
  const { db, sdk } = await load()
  await sdk.setDoc(sdk.doc(db, `races/${raceId}/picks/${uid}`), { ...pick, updatedAt: sdk.serverTimestamp() })
}

export const getTable = (scope: string) => read<SeasonTable>(`scores/${scope}`)
export const getRound = (scope: string, raceId: string) => read<RoundScore>(`scores/${scope}/rounds/${raceId}`)
export const getCareer = (test: boolean) => read<Career>(test ? 'scores/career-teste' : 'scores/career')

export async function getSeason(scope: string): Promise<Season | null> {
  const s = await read<Season>(`seasons/${scope}`)
  return s ? { ...s, champLockAt: toMs(s.champLockAt) } : null
}

export const getChamp = (scope: string, uid: string) => read<ChampPick>(`seasons/${scope}/champs/${uid}`)

export async function saveChamp(scope: string, uid: string, pick: ChampPick): Promise<void> {
  const { db, sdk } = await load()
  await sdk.setDoc(sdk.doc(db, `seasons/${scope}/champs/${uid}`), { ...pick, updatedAt: sdk.serverTimestamp() })
}

// ---------- perfil ----------

export const getProfile = (uid: string) => read<Profile>(`profiles/${uid}`)

/** Perfis de vários jogadores (para as fotos do ranking), em lotes de 30. */
export async function getProfiles(uids: string[]): Promise<Record<string, Profile>> {
  if (!uids.length) return {}
  const { db, sdk } = await load()
  const out: Record<string, Profile> = {}
  for (let i = 0; i < uids.length; i += 30) {
    const chunk = uids.slice(i, i + 30)
    const snap = await sdk.getDocs(sdk.query(sdk.collection(db, 'profiles'), sdk.where(sdk.documentId(), 'in', chunk)))
    snap.docs.forEach((d) => (out[d.id] = d.data() as Profile))
  }
  return out
}

/** O apelido já é de outra conta? */
export async function nickTaken(nick: string, uid: string): Promise<boolean> {
  const owner = await read<{ uid: string }>(`nicks/${nick.toLowerCase()}`)
  return !!owner && owner.uid !== uid
}

/**
 * Grava o perfil e reserva o apelido (em minúsculas) na mesma operação; troca de apelido libera
 * o antigo. As regras conferem que o apelido do perfil está reservado para esta conta.
 */
export async function saveProfile(uid: string, profile: Profile, oldNick: string | null): Promise<void> {
  const { db, sdk } = await load()
  const lower = profile.nick.toLowerCase()
  const batch = sdk.writeBatch(db)
  if (oldNick?.toLowerCase() !== lower) {
    batch.set(sdk.doc(db, `nicks/${lower}`), { uid })
    if (oldNick) batch.delete(sdk.doc(db, `nicks/${oldNick.toLowerCase()}`))
  }
  batch.set(sdk.doc(db, `profiles/${uid}`), { ...profile, updatedAt: sdk.serverTimestamp() })
  await batch.commit()
}

/** Erro do Firestore em texto curto para a tela. */
export function errorCode(e: unknown): string {
  return typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : 'unknown'
}

/** Carrega dados do Firestore; `data` undefined = carregando, null = não existe. */
export function useLoad<T>(load: (() => Promise<T | null>) | null, deps: unknown[]): { data: T | null | undefined; error: string | null } {
  const [state, setState] = useState<{ data: T | null | undefined; error: string | null }>({ data: undefined, error: null })
  // as dependências vêm de quem chama (como no useEffect)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!load) return
    let stop = false
    setState({ data: undefined, error: null })
    load()
      .then((data) => !stop && setState({ data, error: null }))
      .catch((e: unknown) => !stop && setState({ data: null, error: errorCode(e) }))
    return () => {
      stop = true
    }
  }, deps)
  return state
}

