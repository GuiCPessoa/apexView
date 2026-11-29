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
      aria-label="O que é isso? Abre a explicação do Guia"
      title="O que é isso?"
    >
      ?
    </button>
  )
}
