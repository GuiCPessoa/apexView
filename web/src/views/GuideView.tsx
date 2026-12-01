import { useMemo, useState } from 'react'
import photo from '../assets/guide/volante-alpine-2021.jpg'
import TopicModal from '../guide/TopicModal'
import { CATEGORIES, categoryLabel, topicById, topics, type Topic, type TopicCategory } from '../guide/topics'
import WheelViewer from '../guide/WheelViewer'
import { routeHref } from '../lib/route'
import { t } from '../lib/i18n'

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
    return topics().filter(
      (x) => (!category || x.category === category) && (!q || fold(`${x.title} ${x.teaser} ${x.summary}`).includes(q)),
    )
  }, [category, query])
  const showWheel =
    (!category || category === 'O carro') &&
    (!query.trim() || fold(t('volante botoes comandos', 'steering wheel buttons controls')).includes(fold(query.trim())))

  return (
    <>
      <div className="gd-hero">
        <div>
          <div className="kicker">{t('Guia', 'Guide')}</div>
          <h1>{t('Entenda a Fórmula 1', 'Understand Formula 1')}</h1>
          <p className="muted">
            {t(
              'Os conceitos por trás do que você vê no apexView, com animações e exemplos de corridas reais.',
              'The ideas behind what you see on apexView, with animations and examples from real races.',
            )}
          </p>
        </div>
        <label className="gd-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            placeholder={t('Buscar: pneus, safety car, delta…', 'Search: tyres, safety car, delta…')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t('Buscar no Guia', 'Search the Guide')}
          />
        </label>
      </div>
      <div className="gd-chips" role="group" aria-label={t('Filtrar por assunto', 'Filter by topic')}>
        <button type="button" className={!category ? 'on' : undefined} aria-pressed={!category} onClick={() => setCategory(null)}>
          {t('Tudo', 'All')}
        </button>
        {CATEGORIES.map((c) => (
          <button key={c} type="button" className={category === c ? 'on' : undefined} aria-pressed={category === c} onClick={() => setCategory(c)}>
            {categoryLabel(c)}
          </button>
        ))}
      </div>
      <div className="gd-cards">
        {showWheel && (
          <a className="gd-card feature" href={routeHref({ view: 'guide', topic: 'volante' })}>
            <span className="gd-tag">{t('Interativo · foto real', 'Interactive · real photo')}</span>
            <span className="gd-num">01</span>
            <h3>{t('O volante', 'The steering wheel')}</h3>
            <p>
              {t(
                'Mais de 20 comandos nas mãos do piloto. Toque em cada botão de um volante de verdade para ver o que ele faz.',
                'More than 20 controls in the driver’s hands. Tap each button on a real wheel to see what it does.',
              )}
            </p>
            <img src={photo} alt="" loading="lazy" />
            <span className="gd-go">{t('Explorar o volante', 'Explore the wheel')}</span>
          </a>
        )}
        {shown.map((x) => (
          <TopicCard key={x.id} topic={x} />
        ))}
        {!showWheel && shown.length === 0 && <p className="muted">{t(`Nenhum tema com “${query}”.`, `No topic matches “${query}”.`)}</p>}
      </div>
    </>
  )
}

function TopicCard({ topic }: { topic: Topic }) {
  return (
    <a className="gd-card" href={routeHref({ view: 'guide', topic: topic.id })}>
      <span className="gd-num">{topic.n}</span>
      <span className="gd-cat">{categoryLabel(topic.category)}</span>
      <h3>{topic.title}</h3>
      <p>{topic.teaser}</p>
      {topic.id === 'pneus' && (
        <span className="gd-tyres" aria-hidden="true">
          {[['S', 'soft'], ['M', 'medium'], ['H', 'hard'], ['I', 'inter'], ['W', 'wet']].map(([l, c]) => (
            <span key={l} className={`tyre ${c}`}>
              {l}
            </span>
          ))}
        </span>
      )}
      {topic.id === 'bandeiras' && (
        <span className="gd-flags" aria-hidden="true">
          {['#f5c84c', '#e10600', '#3b82f6', '#34d399'].map((c) => (
            <i key={c} style={{ background: c }} />
          ))}
          <i className="chequered" />
        </span>
      )}
      <span className="gd-stat">
        <b>{topic.stat.value}</b>
        <small>{topic.stat.label}</small>
      </span>
      <span className="gd-open">{t('▶ Abrir explicação animada', '▶ Open the animated explainer')}</span>
    </a>
  )
}

function WheelPage() {
  return (
    <section className="guide">
      <nav className="gd-crumbs" aria-label={t('Caminho', 'Breadcrumb')}>
        <a href={routeHref({ view: 'guide', topic: null })}>{t('Guia', 'Guide')}</a> › {categoryLabel('O carro')}
      </nav>
      <div className="kicker">{t('01 · Interativo', '01 · Interactive')}</div>
      <h1 className="gd-title">{t('O volante', 'The steering wheel')}</h1>
      <p className="muted gd-lead">
        {t(
          'Um volante de F1 custa o preço de um carro e controla quase tudo: câmbio, freios, energia e rádio. Este é o da Alpine em 2021. Toque em um comando para saber o que ele faz.',
          'An F1 steering wheel costs as much as a car and controls almost everything: gears, brakes, energy and radio. This is Alpine’s from 2021. Tap a control to find out what it does.',
        )}
      </p>
      <WheelViewer />
    </section>
  )
}
