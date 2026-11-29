import { useEffect, useRef, useState } from 'react'
import { routeHref } from '../lib/route'
import { SCENES } from './scenes'
import { TOPICS, stepAt, type Topic } from './topics'

const LOOP_PAUSE_S = 1.2 // parada no fim antes de recomeçar

interface Props {
  topic: Topic
  onClose: () => void
  /** abre outro tema (anterior/próximo) */
  onOpen: (id: string) => void
}

/**
 * Explicação de um tema: a animação de um lado e o passo a passo do outro. A etapa atual acende junto
 * com a animação, e clicar numa etapa leva a animação até ela. No celular, ocupa a tela inteira.
 */
export default function TopicModal({ topic, onClose, onOpen }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const barRef = useRef<HTMLElement>(null)
  const clock = useRef(0)
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [playing, setPlaying] = useState(!reduceMotion)
  const playingRef = useRef(playing)
  const [step, setStep] = useState(0)
  const bodyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    playingRef.current = playing
  }, [playing])

  // monta a cena do tema e roda a animação
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    svg.replaceChildren()
    const update = SCENES[topic.id]?.(svg)
    if (!update) return
    clock.current = 0
    bodyRef.current?.scrollTo(0, 0)
    let last = performance.now()
    let frame = 0
    let shown = -1
    const loop = (now: number) => {
      // o primeiro quadro pode vir com horário anterior ao do início
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
      last = now
      if (playingRef.current) clock.current += dt
      if (clock.current > topic.duration + LOOP_PAUSE_S) clock.current = 0
      const t = Math.min(clock.current, topic.duration)
      update(t)
      if (barRef.current) barRef.current.style.width = `${(t / topic.duration) * 100}%`
      const k = stepAt(topic, t)
      if (k !== shown) {
        shown = k
        setStep(k)
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [topic])

  // trava a rolagem da página e responde ao teclado
  useEffect(() => {
    document.documentElement.classList.add('tm-lock')
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === ' ' && !(e.target as HTMLElement).closest('button, a, input')) {
        e.preventDefault()
        setPlaying((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.documentElement.classList.remove('tm-lock')
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const goTo = (t: number) => {
    clock.current = t
    setPlaying(true)
  }
  const i = TOPICS.indexOf(topic)
  const prev = TOPICS[(i - 1 + TOPICS.length) % TOPICS.length]
  const next = TOPICS[(i + 1) % TOPICS.length]

  return (
    <>
      <div className="tm-back" onClick={onClose} />
      <div className="tm" role="dialog" aria-modal="true" aria-labelledby="tm-title">
        <button type="button" className="tm-x" onClick={onClose} aria-label="Fechar">
          ×
        </button>
        <div className="tm-anim">
          <svg ref={svgRef} viewBox="0 0 480 300" role="img" aria-label={`Animação: ${topic.title}`} />
          <div className="tm-ctrl">
            <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pausar' : 'Reproduzir'}>
              {playing ? '❚❚' : '▶'}
            </button>
            <div
              className="tm-bar"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                goTo(((e.clientX - r.left) / r.width) * topic.duration)
              }}
            >
              <i ref={barRef} />
              {topic.steps.map((s) => (
                <b key={s.t} style={{ left: `${(s.t / topic.duration) * 100}%` }} />
              ))}
            </div>
            <button type="button" onClick={() => goTo(0)} aria-label="Recomeçar">
              ↺
            </button>
            <span className="tm-tag">{topic.simulation ? 'simulação' : 'ilustração'}</span>
          </div>
        </div>
        <div className="tm-body" ref={bodyRef}>
          <div className="kicker">
            {topic.n} · {topic.category}
          </div>
          <h2 id="tm-title">{topic.title}</h2>
          <p className="tm-one">{topic.summary}</p>
          <h4>Passo a passo</h4>
          <ol className="tm-steps">
            {topic.steps.map((s, k) => (
              <li key={s.t} className={k === step ? 'on' : k < step ? 'done' : undefined} onClick={() => goTo(s.t + 0.01)}>
                <span>{k + 1}</span>
                <div>
                  <b>{s.title}</b>
                  <p>{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <h4>Para entender melhor</h4>
          <div className="tm-more">{topic.more}</div>
          <div className="tm-prac">
            <h4>Na prática</h4>
            <p>{topic.practice.text}</p>
            <a className="tm-go" href={routeHref(topic.practice.route)}>
              {topic.practice.label} →
            </a>
            <div className="tm-dest">
              Leva para: <span>{topic.practice.destination}</span>
            </div>
          </div>
        </div>
        <footer className="tm-foot">
          <button type="button" onClick={() => onOpen(prev.id)}>
            ‹ {prev.title}
          </button>
          <button type="button" onClick={() => onOpen(next.id)}>
            {next.title} ›
          </button>
        </footer>
      </div>
    </>
  )
}
