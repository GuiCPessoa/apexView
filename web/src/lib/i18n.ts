// Idioma do site: português (padrão) ou inglês. Os textos ficam ao lado do código, em pares:
// t('Corrida', 'Race'). A escolha fica salva no navegador; na primeira visita vale o idioma
// do navegador (português → pt, qualquer outro → en). Trocar o idioma remonta o app inteiro
// (App.tsx), então funções fora dos componentes também podem chamar t() sem ficar desatualizadas.
import { useSyncExternalStore } from 'react'

export type Lang = 'pt' | 'en'

export const LANGS: { lang: Lang; label: string; name: string }[] = [
  { lang: 'pt', label: 'PT', name: 'Português' },
  { lang: 'en', label: 'EN', name: 'English' },
]

const KEY = 'apexview.lang'

function detect(): Lang {
  // fora do navegador (testes): português
  if (typeof window === 'undefined') return 'pt'
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'pt' || saved === 'en') return saved
  } catch {
    // armazenamento bloqueado: segue o navegador
  }
  const first = navigator.languages?.[0] ?? navigator.language ?? 'pt'
  return /^pt\b/i.test(first) ? 'pt' : 'en'
}

let current: Lang = detect()
const listeners = new Set<() => void>()

function apply() {
  if (typeof document !== 'undefined') document.documentElement.lang = current === 'en' ? 'en' : 'pt-BR'
}
apply()

export const getLang = (): Lang => current

/** Texto no idioma atual. */
export const t = (pt: string, en: string): string => (current === 'en' ? en : pt)

/** Locale para datas e números (inglês britânico: dia antes do mês e relógio de 24 h, como na F1). */
export const locale = (): string => (current === 'en' ? 'en-GB' : 'pt-BR')

export function setLang(lang: Lang) {
  if (lang === current) return
  current = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    // sem armazenamento: vale só nesta visita
  }
  apply()
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Idioma atual, re-renderizando quando ele muda. */
export const useLang = (): Lang => useSyncExternalStore(subscribe, getLang, getLang)

/** Posição: "3º" em português, "P3" em inglês; sem posição, "–". */
export const ord = (n: number | string | null | undefined): string =>
  n == null || n === '–' ? '–' : current === 'en' ? `P${n}` : `${n}º`

/** Nome do país no idioma atual a partir do código ISO de 2 letras; sem código, o nome já exportado (em português). */
export function countryName(code: string | null | undefined, exported: string): string {
  if (current === 'pt' || !code) return exported
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? exported
  } catch {
    return exported
  }
}
