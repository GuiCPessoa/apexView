import { lazy, Suspense, useEffect, useState } from 'react'
import { GUIDE_EVENT } from './help'
import { topicById } from './topics'

// só baixa as animações quando alguém abre uma explicação
const TopicModal = lazy(() => import('./TopicModal'))

/** Abre a explicação de um tema por cima de qualquer tela (botões "?" dos gráficos). */
export default function GuideHost() {
  const [id, setId] = useState<string | null>(null)
  useEffect(() => {
    const onOpen = (e: Event) => setId((e as CustomEvent<string>).detail)
    // seguir um link da explicação (ex.: "Na prática") fecha a janela
    const onRoute = () => setId(null)
    window.addEventListener(GUIDE_EVENT, onOpen)
    window.addEventListener('hashchange', onRoute)
    return () => {
      window.removeEventListener(GUIDE_EVENT, onOpen)
      window.removeEventListener('hashchange', onRoute)
    }
  }, [])
  const topic = topicById(id)
  if (!topic) return null
  return (
    <Suspense fallback={null}>
      <TopicModal topic={topic} onClose={() => setId(null)} onOpen={setId} />
    </Suspense>
  )
}
