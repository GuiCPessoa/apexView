import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type TouchEvent } from 'react'
import photo from '../assets/guide/volante-alpine-2021.jpg'
import {
  PHOTO_ASPECT,
  photoCredit,
  WHEEL_CONTROLS,
  WHEEL_GROUPS,
  markPosition,
  nearestControl,
  zoomTo,
  type WheelControl,
} from './wheel'
import { t } from '../lib/i18n'

const TOUR_MS = 4200
const PHONE_MAX = 600
const byId = new Map(WHEEL_CONTROLS.map((c) => [c.id, c]))

/**
 * Foto real de um volante de F1 com os comandos clicáveis. Ao escolher um comando, a foto aproxima,
 * ele ganha um anel e abre a explicação: um balão ao lado (computador) ou uma folha no rodapé (celular).
 */
export default function WheelViewer() {
  const stageRef = useRef<HTMLDivElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const tiltRef = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [selected, setSelected] = useState<string | null>(null)
  const [marks, setMarks] = useState(true)
  const [touring, setTouring] = useState(false)
  const [drag, setDrag] = useState(0)
  const dragStart = useRef<number | null>(null)

  const phone = size.w > 0 && size.w < PHONE_MAX
  const control = selected ? byId.get(selected) : undefined
  const zoom = control && size.w ? zoomTo(control, size.w, size.h, phone) : null

  // tamanho natural da foto (o zoom é transform e não muda o layout)
  useLayoutEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    const measure = () => setSize({ w: wrap.clientWidth, h: wrap.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(wrap)
    return () => observer.disconnect()
  }, [])

  const select = useCallback(
    (id: string) => {
      setSelected(id)
      if (tiltRef.current) tiltRef.current.style.transform = ''
      // celular: a foto sobe para ficar visível acima da folha
      const stage = stageRef.current
      if (stage && stage.clientWidth < PHONE_MAX) {
        const top = stage.getBoundingClientRect().top + window.scrollY - 64
        if (Math.abs(window.scrollY - top) > 4) window.scrollTo({ top, behavior: 'smooth' })
      }
    },
    [],
  )
  const close = useCallback(() => {
    setSelected(null)
    setTouring(false)
  }, [])
  const step = useCallback(
    (delta: number) => {
      setSelected((cur) => {
        const i = WHEEL_CONTROLS.findIndex((c) => c.id === cur)
        return WHEEL_CONTROLS[(i + delta + WHEEL_CONTROLS.length) % WHEEL_CONTROLS.length].id
      })
    },
    [],
  )

  // tour guiado
  useEffect(() => {
    if (!touring) return
    const id = setInterval(() => step(1), TOUR_MS)
    return () => clearInterval(id)
  }, [touring, step])

  // teclado: Esc fecha, setas passam de comando
  useEffect(() => {
    if (!selected) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, close, step])

  // balão ao lado do comando (computador), já na posição depois do zoom
  useLayoutEffect(() => {
    const pop = popRef.current
    const stage = stageRef.current
    if (!pop || !stage || !zoom || phone) return
    const W = stage.clientWidth
    const H = stage.clientHeight
    const pw = pop.offsetWidth
    const ph = pop.offsetHeight
    const gap = zoom.size / 2 + 18
    const left = zoom.cx + gap + pw < W - 10 ? zoom.cx + gap : zoom.cx - gap - pw
    pop.style.left = `${Math.max(10, left)}px`
    pop.style.top = `${Math.min(H - ph - 10, Math.max(10, zoom.cy - 50))}px`
  })

  const onPhoto = (e: React.MouseEvent<HTMLImageElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const id = nearestControl(e.clientX - r.left, e.clientY - r.top, r.width, r.height, phone ? 38 : 30)
    if (id) {
      setTouring(false)
      select(id)
    } else close()
  }
  // inclinação leve acompanhando o mouse: dá profundidade à foto
  const onTilt = (e: PointerEvent<HTMLDivElement>) => {
    const tilt = tiltRef.current
    if (!tilt || e.pointerType !== 'mouse' || selected) return
    const r = e.currentTarget.getBoundingClientRect()
    const kx = (e.clientX - r.left) / r.width - 0.5
    const ky = (e.clientY - r.top) / r.height - 0.5
    tilt.style.transform = `rotateY(${kx * 7}deg) rotateX(${-ky * 5}deg) scale(1.01)`
  }
  // folha do celular: arrastar para baixo fecha
  const onTouchStart = (e: TouchEvent) => {
    if (phone) dragStart.current = e.touches[0].clientY
  }
  const onTouchMove = (e: TouchEvent) => {
    if (dragStart.current != null) setDrag(Math.max(0, e.touches[0].clientY - dragStart.current))
  }
  const onTouchEnd = () => {
    if (dragStart.current == null) return
    dragStart.current = null
    if (drag > 70) close()
    setDrag(0)
  }

  const index = control ? WHEEL_CONTROLS.indexOf(control) : -1
  return (
    <div className="wh-layout">
      <div className="wh-col">
        <div
          ref={stageRef}
          className={`wh-stage ${marks ? '' : 'no-marks'} ${zoom ? 'zoomed' : ''}`}
          onPointerMove={onTilt}
          onPointerLeave={() => tiltRef.current && (tiltRef.current.style.transform = '')}
        >
          <div ref={tiltRef} className="wh-tilt">
            <div
              ref={wrapRef}
              className="wh-photo"
              style={zoom ? { transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`, ['--s' as string]: zoom.scale } : undefined}
            >
              <img
                src={photo}
                alt={t('Volante de F1 da Alpine, temporada 2021, visto de frente', 'Alpine F1 steering wheel, 2021 season, seen from the front')}
                draggable={false}
                onClick={onPhoto}
              />
              {WHEEL_CONTROLS.map((c) => (
                <span
                  key={c.id}
                  className={`wh-ring ${c.h ? 'rect' : ''} ${c.id === selected ? 'on' : ''}`}
                  style={{ left: `${c.x}%`, top: `${c.y}%`, width: `${c.w}%`, height: c.h ? `${c.h}%` : `${c.w * PHOTO_ASPECT}%` }}
                />
              ))}
              {WHEEL_CONTROLS.map((c, i) => {
                const [mx, my] = markPosition(c)
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`wh-mark ${c.id === selected ? 'on' : ''}`}
                    style={{ left: `${mx}%`, top: `${my}%` }}
                    aria-label={`${i + 1} · ${c.name}`}
                    title={c.name}
                    onClick={() => {
                      setTouring(false)
                      select(c.id)
                    }}
                  >
                    {i + 1}
                  </button>
                )
              })}
            </div>
          </div>
          {!zoom && (
            <div className="wh-hint">
              <span className="desk">{t('Clique num número ou direto no botão', 'Click a number or the button itself')}</span>
              <span className="touch">{t('Toque num ponto vermelho', 'Tap a red dot')}</span>
            </div>
          )}
          <div className="wh-tools">
            <button type="button" className={`wh-tbtn ${marks ? 'primary' : ''}`} onClick={() => setMarks((m) => !m)} aria-pressed={marks}>
              {t('Números', 'Numbers')}
            </button>
            <button
              type="button"
              className="wh-tbtn primary"
              onClick={() => {
                if (touring) return setTouring(false)
                select(WHEEL_CONTROLS[0].id)
                setTouring(true)
              }}
            >
              {touring ? t('❚❚ Parar', '❚❚ Stop') : '▶ Tour'}
            </button>
            {zoom && (
              <button type="button" className="wh-tbtn" onClick={close}>
                {t('⤺ Ver inteiro', '⤺ Show all')}
              </button>
            )}
          </div>
          {control && (
            <Explanation
              ref={popRef}
              control={control}
              index={index}
              phone={phone}
              drag={drag}
              onClose={close}
              onStep={(d) => {
                setTouring(false)
                step(d)
              }}
              touch={{ onTouchStart, onTouchMove, onTouchEnd }}
            />
          )}
        </div>
        <div className="wh-credit">{photoCredit()}</div>
      </div>
      <div className="wh-side">
        {WHEEL_GROUPS.map((g) => (
          <div key={g.id} className="wh-group">
            <h4>{g.label}</h4>
            <ul>
              {WHEEL_CONTROLS.filter((c) => c.group === g.id).map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className={c.id === selected ? 'on' : undefined}
                    onClick={() => {
                      setTouring(false)
                      select(c.id)
                    }}
                  >
                    <span className="n">{WHEEL_CONTROLS.indexOf(c) + 1}</span>
                    {c.name}
                    <small>{c.short}</small>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {phone && control && <div className="wh-backdrop" onClick={close} />}
    </div>
  )
}

interface ExplanationProps {
  ref: React.Ref<HTMLDivElement>
  control: WheelControl
  index: number
  phone: boolean
  drag: number
  onClose: () => void
  onStep: (delta: number) => void
  touch: { onTouchStart: (e: TouchEvent) => void; onTouchMove: (e: TouchEvent) => void; onTouchEnd: () => void }
}

/** Balão (computador) ou folha que sobe do rodapé (celular) com a explicação do comando. */
function Explanation({ ref, control: c, index, phone, drag, onClose, onStep, touch }: ExplanationProps) {
  return (
    <div
      ref={ref}
      className={`wh-pop ${phone ? 'sheet' : ''}`}
      role="dialog"
      aria-label={c.name}
      style={phone && drag ? { transform: `translateY(${drag}px)` } : undefined}
      {...touch}
    >
      {phone && <div className="wh-handle" />}
      <header>
        <span className="n">{index + 1}</span>
        <h5>{c.name}</h5>
        <button type="button" className="x" onClick={onClose} aria-label={t('Fechar', 'Close')}>
          ×
        </button>
      </header>
      {c.rule && <span className="wh-rule">{c.rule}</span>}
      <p>
        <b>{t('O que é', 'What it is')}</b>
        {c.what}
      </p>
      <p>
        <b>{t('Como funciona', 'How it works')}</b>
        {c.does}
      </p>
      <p className="ex">
        <b>{t('Na pista', 'On track')}</b>
        {c.example}
      </p>
      <div className="wh-when">
        {t('Quando usa:', 'When it’s used:')} <span>{c.when}</span>
      </div>
      <footer>
        <button type="button" onClick={() => onStep(-1)}>
          ‹ {t('Anterior', 'Previous')}
        </button>
        <span>
          {index + 1} {t('de', 'of')} {WHEEL_CONTROLS.length}
        </span>
        <button type="button" onClick={() => onStep(1)}>
          {t('Próximo', 'Next')} ›
        </button>
      </footer>
    </div>
  )
}
