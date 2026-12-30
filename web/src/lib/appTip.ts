/** Popup "Use o apexView como app": quando mostrar e quantas vezes. Lógica pura, sem tocar no DOM. */

export const APP_TIP_KEY = 'apexview:app-tip'
export const APP_TIP_MAX_VISITS = 3

export interface AppTipState {
  /** Visitas de aba (no celular, fora do app instalado) em que a contagem já foi feita. */
  visits: number
  /** "Não mostrar de novo" foi escolhido. */
  dismissed: boolean
}

export interface AppTipEnv {
  mobile: boolean
  /** Aberto como app instalado (tela inicial): não mostra nada. */
  standalone: boolean
  /** Primeira vez que a aba carrega nesta sessão do navegador (reload não conta de novo). */
  newVisit: boolean
}

export type AppTipPlatform = 'ios' | 'android' | 'other'

export const EMPTY_APP_TIP: AppTipState = { visits: 0, dismissed: false }

/** Conta a visita e diz se o popup aparece nela. */
export function appTipForVisit(state: AppTipState, env: AppTipEnv): { state: AppTipState; show: boolean } {
  if (!env.mobile || env.standalone || !env.newVisit) return { state, show: false }
  const next = { ...state, visits: state.visits + 1 }
  return { state: next, show: !next.dismissed && next.visits <= APP_TIP_MAX_VISITS }
}

export function parseAppTipState(raw: string | null | undefined): AppTipState {
  if (!raw) return EMPTY_APP_TIP
  try {
    const data = JSON.parse(raw) as Partial<AppTipState>
    const visits = Number.isFinite(data.visits) && data.visits! > 0 ? Math.floor(data.visits!) : 0
    return { visits, dismissed: data.dismissed === true }
  } catch {
    return EMPTY_APP_TIP
  }
}

export function platformFromUserAgent(ua: string): AppTipPlatform {
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'other'
}
