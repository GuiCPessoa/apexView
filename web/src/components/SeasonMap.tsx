// Globo 3D da temporada (tela Calendário), com MapLibre GL JS e o tema escuro do OpenFreeMap
// (OpenStreetMap, grátis, sem token). Carregado só nesta tela (React.lazy).
// Cada rodada vira um número no globo; ao escolher uma, a câmera voa até o circuito e enquadra o
// traçado exato (data/{ano}/circuits.json) em vermelho.
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import {
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type ExpressionSpecification,
  type StyleSpecification,
} from 'maplibre-gl'
import { useEffect, useRef, useState, type RefObject } from 'react'
import {
  distanceKm,
  flightDuration,
  frameTrack,
  globeFitZoom,
  greatCircle,
  isBehindGlobe,
  trackShape,
  type LngLat,
  type TrackShape,
} from '../lib/seasonMap'
import type { Circuits } from '../types/data'
import { getLang, t } from '../lib/i18n'

setWorkerUrl(workerUrl)

export interface SeasonMapRound {
  round: number
  name: string
  lon: number
  lat: number
  state: 'done' | 'next' | 'future'
  /** cor da equipe vencedora (rodadas disputadas) */
  color: string | null
}

interface Props {
  rounds: SeasonMapRound[]
  circuits: Circuits | null
  selected: number | null
  onSelect: (round: number) => void
  /** elementos por cima do mapa: a câmera enquadra a área livre entre eles */
  overlayTop: RefObject<HTMLElement | null>
  overlayBottom: RefObject<HTMLElement | null>
}

const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark'
const ACCENT = '#e10600'
const PITCH = 45
const CLOSE_ZOOM = 9 // daqui para perto os números viram pontos e o traçado aparece

let styleRequest: Promise<StyleSpecification> | null = null
function loadStyle(): Promise<StyleSpecification> {
  styleRequest ??= fetch(STYLE_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json() as Promise<StyleSpecification>
    })
    .catch((e: unknown) => {
      styleRequest = null
      throw e
    })
  return styleRequest
}

/** Tema Dark do OpenFreeMap com projeção de globo, atmosfera e nomes no idioma do site. */
function seasonStyle(base: StyleSpecification): StyleSpecification {
  const style = structuredClone(base)
  const name: ExpressionSpecification =
    getLang() === 'en'
      ? ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']]
      : ['coalesce', ['get', 'name:pt'], ['get', 'name:latin'], ['get', 'name_en'], ['get', 'name']]
  style.projection = { type: 'globe' }
  style.sky = { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 8, 0] }
  // pistas de pouso pretas cobriam o traçado (Silverstone foi um aeródromo)
  style.layers = style.layers.filter((layer) => !/^aeroway-(runway|taxiway)/.test(layer.id))
  for (const layer of style.layers) {
    // o tema cita ícones que não existem no sprite dele (nada aparece, só avisos no console)
    if (layer.type === 'fill' && layer.paint?.['fill-pattern'] === 'wood-pattern') delete layer.paint['fill-pattern']
    if (layer.type === 'symbol' && JSON.stringify(layer.layout?.['icon-image'] ?? '').includes('circle-11')) delete layer.layout!['icon-image']
    // os escudos de rodovia mostram o número da via, não o nome
    if (layer.type === 'symbol' && layer.id !== 'highway_name_motorway' && layer.layout?.['text-field']) {
      layer.layout['text-field'] = name
    }
  }
  return style
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function SeasonMap({ rounds, circuits, selected, onSelect, overlayTop, overlayBottom }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markersRef = useRef(new Map<number, { wrap: HTMLDivElement; button: HTMLButtonElement; marker: Marker }>())
  const spinningRef = useRef(true)
  const onSelectRef = useRef(onSelect)
  const prevSelected = useRef<number | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  // dados que só mudam com a temporada (o componente é remontado a cada ano)
  const roundsRef = useRef(rounds)
  const shapesRef = useRef(new Map<number, TrackShape>())
  useEffect(() => {
    roundsRef.current = rounds
  }, [rounds])

  const pads = (): { top: number; bottom: number; left: number; right: number } => ({
    top: (overlayTop.current?.offsetHeight ?? 0) + 8,
    bottom: overlayBottom.current?.offsetHeight ?? 0,
    left: 0,
    right: 0,
  })
  const freeArea = () => {
    const el = containerRef.current
    const p = pads()
    return { width: el?.clientWidth ?? 0, height: Math.max(0, (el?.clientHeight ?? 0) - p.top - p.bottom) }
  }

  // cria o mapa
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let cancelled = false
    let raf = 0
    let observer: ResizeObserver | null = null
    const markers = markersRef.current

    for (const [round, c] of Object.entries(circuits?.circuits ?? {})) {
      const shape = trackShape(c.coordinates)
      if (shape) shapesRef.current.set(Number(round), shape)
    }

    loadStyle()
      .then((base) => {
        if (cancelled) return
        const all = roundsRef.current
        const start = all.find((r) => r.state === 'next') ?? all[all.length - 1]
        const area = freeArea()
        const map = new MapLibreMap({
          container,
          style: seasonStyle(base),
          center: start ? [start.lon - 25, 18] : [0, 18],
          zoom: globeFitZoom(area.width, area.height),
          maxZoom: 17.5,
          renderWorldCopies: false,
          attributionControl: { compact: true },
        })
        mapRef.current = map
        map.setPadding(pads())
        map.addControl(new NavigationControl({ showCompass: true, visualizePitch: true }), 'top-right')

        // a área livre muda com o tamanho da tela; nunca mexe no mapa no meio de um voo
        let padKey = JSON.stringify(pads())
        const applyPads = () => {
          const p = pads()
          container.style.setProperty('--map-top', `${p.top}px`)
          container.style.setProperty('--map-bottom', `${p.bottom}px`)
          const key = JSON.stringify(p)
          if (key === padKey) return
          if (map.isMoving()) {
            map.once('moveend', applyPads)
            return
          }
          padKey = key
          map.setPadding(p)
        }
        applyPads()
        observer = new ResizeObserver(applyPads)
        observer.observe(container)
        if (overlayTop.current) observer.observe(overlayTop.current)
        if (overlayBottom.current) observer.observe(overlayBottom.current)

        map.on('load', () => {
          // rota da temporada: arcos entre rodadas seguidas (disputadas em branco, a disputar tracejadas)
          const legs = all.slice(1).map((r, i) => ({
            type: 'Feature' as const,
            properties: { done: r.state === 'done' ? 1 : 0 },
            geometry: { type: 'LineString' as const, coordinates: greatCircle([all[i].lon, all[i].lat], [r.lon, r.lat]) },
          }))
          map.addSource('legs', { type: 'geojson', data: { type: 'FeatureCollection', features: legs } })
          map.addLayer({
            id: 'legs-done',
            type: 'line',
            source: 'legs',
            filter: ['==', ['get', 'done'], 1],
            paint: { 'line-color': '#ececf0', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 6, 0.25, 9, 0], 'line-width': 1.4 },
          })
          map.addLayer({
            id: 'legs-future',
            type: 'line',
            source: 'legs',
            filter: ['==', ['get', 'done'], 0],
            paint: {
              'line-color': ACCENT,
              'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.9, 9, 0],
              'line-width': 1.6,
              'line-dasharray': [2, 2],
            },
          })

          // traçados: acima de ruas, ferrovias e nomes de ruas; abaixo dos nomes de cidades
          const features = Object.entries(circuits?.circuits ?? {}).map(([round, c]) => ({
            type: 'Feature' as const,
            properties: { round: Number(round) },
            geometry: { type: 'LineString' as const, coordinates: c.coordinates },
          }))
          map.addSource('tracks', { type: 'geojson', data: { type: 'FeatureCollection', features } })
          const before = map.getLayer('place_other') ? 'place_other' : undefined
          const width = (...stops: number[]): ExpressionSpecification => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops]
          const line = { type: 'line', source: 'tracks', minzoom: 8, layout: { 'line-cap': 'round', 'line-join': 'round' } } as const
          map.addLayer(
            { ...line, id: 'track-glow', paint: { 'line-color': ACCENT, 'line-opacity': 0.35, 'line-blur': 6, 'line-width': width(8, 3, 13, 12, 17, 46) } },
            before,
          )
          map.addLayer({ ...line, id: 'track', paint: { 'line-color': '#ff2a1f', 'line-width': width(8, 1, 13, 3.5, 17, 15) } }, before)
          setReady(true)
        })

        // esconde os números atrás do globo; de perto, viram pontos discretos
        const occlude = () => {
          const c = map.getCenter()
          const zoom = map.getZoom()
          for (const [round, m] of markersRef.current) {
            const r = roundsRef.current.find((x) => x.round === round)
            if (r) m.wrap.classList.toggle('behind', isBehindGlobe([c.lng, c.lat], [r.lon, r.lat], zoom))
          }
          container.classList.toggle('close', zoom > CLOSE_ZOOM)
        }
        map.on('move', occlude)
        map.on('load', occlude)

        // giro lento do globo enquanto ninguém mexe
        for (const ev of ['mousedown', 'touchstart', 'wheel', 'dragstart'] as const) map.on(ev, () => (spinningRef.current = false))
        if (reducedMotion()) spinningRef.current = false
        let last = 0
        const spin = (t: number) => {
          if (spinningRef.current && last && !map.isMoving()) {
            const c = map.getCenter()
            map.setCenter([c.lng + (t - last) * 0.0025, c.lat])
          }
          last = t
          raf = requestAnimationFrame(spin)
        }
        raf = requestAnimationFrame(spin)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      observer?.disconnect()
      mapRef.current?.remove()
      mapRef.current = null
      markers.clear()
    }
    // o mapa é criado uma vez por temporada (key={year} no pai)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // números das rodadas no globo
  const markerKey = rounds.map((r) => `${r.round}:${r.state}:${r.color}`).join('|')
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const markers = markersRef.current
    for (const m of markers.values()) m.marker.remove()
    markers.clear()
    for (const r of rounds) {
      // o MapLibre posiciona o invólucro; o botão de dentro é o visual (pode crescer sem brigar com o transform)
      const wrap = document.createElement('div')
      wrap.className = 'gm-wrap'
      const button = document.createElement('button')
      button.type = 'button'
      button.className = `gm ${r.state}`
      button.setAttribute('aria-label', t(`R${r.round} ${r.name}: ver no mapa`, `R${r.round} ${r.name}: show on the map`))
      if (r.state === 'done' && r.color) button.style.background = r.color
      button.textContent = String(r.round)
      const label = document.createElement('span')
      label.className = 'gm-label'
      label.textContent = r.name
      button.append(label)
      button.addEventListener('click', (e) => {
        e.stopPropagation()
        onSelectRef.current(r.round)
      })
      wrap.append(button)
      markers.set(r.round, { wrap, button, marker: new Marker({ element: wrap }).setLngLat([r.lon, r.lat]).addTo(map) })
    }
    map.fire('move')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markerKey, ready])

  // voo até a rodada escolhida (ou de volta ao globo)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    for (const [round, m] of markersRef.current) m.button.classList.toggle('sel', round === selected)
    const before = prevSelected.current
    prevSelected.current = selected
    const c = map.getCenter()
    if (selected == null) {
      if (before == null) return
      const area = freeArea()
      map.flyTo({ center: [c.lng, 15], zoom: globeFitZoom(area.width, area.height), pitch: 0, bearing: 0, duration: 1800, curve: 1.4 })
      if (!reducedMotion()) map.once('moveend', () => (spinningRef.current = true))
      return
    }
    const r = roundsRef.current.find((x) => x.round === selected)
    if (!r) return
    spinningRef.current = false
    const shape = shapesRef.current.get(r.round)
    const area = freeArea()
    const narrow = area.width < 641
    const cam = shape
      ? frameTrack(shape, area.width - 2 * (narrow ? 24 : 80), area.height - 70)
      : { center: [r.lon, r.lat] as LngLat, zoom: 14, bearing: 0 }
    map.flyTo({ ...cam, pitch: PITCH, duration: flightDuration(distanceKm([c.lng, c.lat], [r.lon, r.lat])), curve: 1.5 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, ready])

  return (
    <div ref={containerRef} className="season-map" aria-label={t('Globo com os circuitos da temporada', 'Globe with the season’s circuits')}>
      {failed && (
        <p className="season-map-error">
          {t(
            'Não foi possível carregar o mapa agora. Os cartões abaixo continuam funcionando.',
            'The map couldn’t load right now. The cards below still work.',
          )}
        </p>
      )}
    </div>
  )
}
