import { t } from '../lib/i18n'
// Botão "?" dos gráficos: abre a explicação de um tema do Guia por cima da tela atual (ver GuideHost).
export const GUIDE_EVENT = 'apexview:guide'

export function openGuide(topic: string): void {
  window.dispatchEvent(new CustomEvent<string>(GUIDE_EVENT, { detail: topic }))
}

export function HelpButton({ topic }: { topic: string }) {
  return (
    <button
      type="button"
      className="help-q"
      onClick={(e) => {
        e.stopPropagation()
        openGuide(topic)
      }}
      aria-label={t('O que é isso? Abre a explicação do Guia', 'What is this? Opens the Guide explainer')}
      title={t('O que é isso?', 'What is this?')}
    >
      ?
    </button>
  )
}
