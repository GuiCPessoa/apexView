import { useEffect, useRef } from 'react'
import { APP_TIP_KEY, EMPTY_APP_TIP, appTipForVisit, parseAppTipState, platformFromUserAgent } from '../lib/appTip'
import { t } from '../lib/i18n'
import './appTip.css'

/** Sessão da aba: um reload não conta como visita nova. */
const VISIT_KEY = 'apexview:app-tip:visit'

const ShareIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12M8 7l4-4 4 4M7 11H5v10h14V11h-2" />
  </svg>
)

const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M12 8v8M8 12h8" />
  </svg>
)

/** Popup que ensina a usar o site como app. Aparece só nas primeiras visitas no celular. */
export default function AppTip() {
  const dialog = useRef<HTMLDialogElement>(null)
  const checked = useRef(false)
  const platform = platformFromUserAgent(navigator.userAgent)

  useEffect(() => {
    // StrictMode roda o efeito duas vezes em desenvolvimento: a visita conta uma vez só
    if (checked.current) return
    checked.current = true

    const mobile = window.matchMedia('(max-width: 600px)').matches
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    let newVisit = true
    let state = EMPTY_APP_TIP
    try {
      newVisit = sessionStorage.getItem(VISIT_KEY) !== '1'
      state = parseAppTipState(localStorage.getItem(APP_TIP_KEY))
    } catch {
      // navegador com armazenamento bloqueado: o popup aparece sem contar visitas
    }

    const result = appTipForVisit(state, { mobile, standalone, newVisit })
    try {
      if (newVisit) sessionStorage.setItem(VISIT_KEY, '1')
      if (result.state !== state) localStorage.setItem(APP_TIP_KEY, JSON.stringify(result.state))
    } catch {
      // sem armazenamento, o popup ainda pode aparecer nesta visita
    }
    if (result.show) {
      dialog.current?.showModal()
      // foco na janela, e não no "✕": o leitor de tela lê o título e o botão não abre com contorno
      dialog.current?.focus()
    }
  }, [])

  const close = () => dialog.current?.close()

  const dismiss = () => {
    try {
      const state = parseAppTipState(localStorage.getItem(APP_TIP_KEY))
      localStorage.setItem(APP_TIP_KEY, JSON.stringify({ ...state, dismissed: true }))
    } catch {
      // sem armazenamento, o popup só some nesta visita
    }
    close()
  }

  const steps =
    platform === 'ios'
      ? [
          t('Abra o site no Safari.', 'Open the site in Safari.'),
          <>{t('Toque em', 'Tap')} <ShareIcon /> <b>{t('Compartilhar', 'Share')}</b>.</>,
          <>{t('Role e toque em', 'Scroll and tap')} <PlusIcon /> <b>{t('Tela de Início', 'Add to Home Screen')}</b>.</>,
          <>{t('Toque em', 'Tap')} <b>{t('Adicionar', 'Add')}</b>.</>,
        ]
      : platform === 'android'
        ? [
            t('Abra o site no Chrome.', 'Open the site in Chrome.'),
            <>{t('Toque em', 'Tap')} <b>⋮</b> {t('no canto superior.', 'in the top corner.')}</>,
            <>
              {t('Toque em', 'Tap')} <b>{t('Adicionar à tela inicial', 'Add to Home screen')}</b>{' '}
              {t('ou', 'or')} <b>{t('Instalar app', 'Install app')}</b>.
            </>,
          ]
        : [
            t('Abra o menu do navegador.', 'Open the browser menu.'),
            <>{t('Escolha', 'Choose')} <b>{t('Adicionar à tela inicial', 'Add to Home screen')}</b>.</>,
          ]

  return (
    <dialog ref={dialog} className="app-tip" tabIndex={-1} aria-labelledby="app-tip-title">
      <div className="app-tip-box">
        <div className="app-tip-head">
          <img src="/apple-touch-icon.png" alt="" width="44" height="44" />
          <h2 id="app-tip-title">{t('Use o apexView como app', 'Use apexView as an app')}</h2>
          <button type="button" className="app-tip-x" onClick={close} aria-label={t('Fechar', 'Close')}>
            ✕
          </button>
        </div>
        <p className="app-tip-sub">
          {t(
            'Adicione o site à tela inicial e abra-o sem a barra do navegador.',
            'Add the site to your home screen and open it without the browser bar.',
          )}
        </p>
        {platform !== 'other' && (
          <p className="app-tip-platform">{platform === 'ios' ? 'iPhone (Safari)' : 'Android (Chrome)'}</p>
        )}
        <ol className="app-tip-steps">
          {steps.map((step, i) => (
            <li key={i}>
              <i aria-hidden="true">{i + 1}</i>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <p className="app-tip-note">
          {t(
            'Não precisa de loja: o ícone fica na tela inicial, como um app.',
            'No store needed: the icon stays on your home screen, like an app.',
          )}
        </p>
        <button type="button" className="btn app-tip-ok" onClick={close}>
          {t('Entendi', 'Got it')}
        </button>
        <button type="button" className="app-tip-never" onClick={dismiss}>
          {t('Não mostrar de novo', "Don't show again")}
        </button>
      </div>
    </dialog>
  )
}
