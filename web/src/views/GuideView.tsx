import { useMemo, useState } from 'react'
import photo from '../assets/guide/volante-alpine-2021.jpg'
import TopicModal from '../guide/TopicModal'
import { CATEGORIES, TOPICS, topicById, type Topic, type TopicCategory } from '../guide/topics'
import WheelViewer from '../guide/WheelViewer'
import { routeHref } from '../lib/route'

const go = (topic: string | null) => (window.location.hash = routeHref({ view: 'guide', topic }))

/** Tira acentos e caixa, para a busca achar "estrategia" e "Estratégia". */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Guia: conceitos da F1 explicados com animações e exemplos reais do apexView. */
export default function GuideView({ topic }: { topic: string | null }) {
  if (topic === 'volante') return <WheelPage />
  const open = topicById(topic)
  return (
    <section className="guide">
      <GuideHome />
      {open && <TopicModal topic={open} onClose={() => go(null)} onOpen={go} />}
    </section>
  )
}

function GuideHome() {
  const [category, setCategory] = useState<TopicCategory | null>(null)
  const [query, setQuery] = useState('')
  const shown = useMemo(() => {
    const q = fold(query.trim())
    return TOPICS.filter(
      (t) => (!category || t.category === category) && (!q || fold(`${t.title} ${t.teaser} ${t.summary}`).includes(q)),
    )
  }, [category, query])
  const showWheel = (!category || category === 'O carro') && (!query.trim() || fold('volante botoes comandos').includes(fold(query.trim())))

  return (
    <>
      <div className="gd-hero">
        <div>
          <div className="kicker">Guia</div>
          <h1>Entenda a Fórmula 1</h1>
          <p className="muted">Os conceitos por trás do que você vê no apexView, com animações e exemplos de corridas reais.</p>
        </div>
        <label className="gd-search">
          <span aria-hidden="true">⌕</span>
          <input type="search" placeholder="Buscar: pneus, safety car, delta…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar no Guia" />
        </label>
      </div>
      <div className="gd-chips" role="group" aria-label="Filtrar por assunto">
        <button type="button" className={!category ? 'on' : undefined} aria-pressed={!category} onClick={() => setCategory(null)}>
          Tudo
        </button>
        {CATEGORIES.map((c) => (
          <button key={c} type="button" className={category === c ? 'on' : undefined} aria-pressed={category === c} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="gd-cards">
        {showWheel && (
          <a className="gd-card feature" href={routeHref({ view: 'guide', topic: 'volante' })}>
            <span className="gd-tag">Interativo · foto real</span>
            <span className="gd-num">01</span>
            <h3>O volante</h3>
            <p>Mais de 20 comandos nas mãos do piloto. Toque em cada botão de um volante de verdade para ver o que ele faz.</p>
            <img src={photo} alt="" loading="lazy" />
            <span className="gd-go">Explorar o volante</span>
          </a>
        )}
        {shown.map((t) => (
          <TopicCard key={t.id} topic={t} />
        ))}
        {!showWheel && shown.length === 0 && <p className="muted">Nenhum tema com “{query}”.</p>}
      </div>
    </>
  )
}

function TopicCard({ topic: t }: { topic: Topic }) {
  return (
    <a className="gd-card" href={routeHref({ view: 'guide', topic: t.id })}>
      <span className="gd-num">{t.n}</span>
      <span className="gd-cat">{t.category}</span>
      <h3>{t.title}</h3>
      <p>{t.teaser}</p>
      {t.id === 'pneus' && (
        <span className="gd-tyres" aria-hidden="true">
          {[['S', 'soft'], ['M', 'medium'], ['H', 'hard'], ['I', 'inter'], ['W', 'wet']].map(([l, c]) => (
            <span key={l} className={`tyre ${c}`}>
              {l}
            </span>
          ))}
        </span>
      )}
      {t.id === 'bandeiras' && (
        <span className="gd-flags" aria-hidden="true">
          {['#f5c84c', '#e10600', '#3b82f6', '#34d399'].map((c) => (
            <i key={c} style={{ background: c }} />
          ))}
          <i className="chequered" />
        </span>
      )}
      <span className="gd-stat">
        <b>{t.stat.value}</b>
        <small>{t.stat.label}</small>
      </span>
      <span className="gd-open">▶ Abrir explicação animada</span>
    </a>
  )
}

function WheelPage() {
  return (
    <section className="guide">
      <nav className="gd-crumbs" aria-label="Caminho">
        <a href={routeHref({ view: 'guide', topic: null })}>Guia</a> › O carro
      </nav>
      <div className="kicker">01 · Interativo</div>
      <h1 className="gd-title">O volante</h1>
      <p className="muted gd-lead">
        Um volante de F1 custa o preço de um carro e controla quase tudo: câmbio, freios, energia e rádio. Este é o da Alpine em
        2021. Toque em um comando para saber o que ele faz.
      </p>
      <WheelViewer />
    </section>
  )
}
