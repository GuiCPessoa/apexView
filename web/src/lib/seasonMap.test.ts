import { describe, expect, it } from 'vitest'
import {
  angularDistance,
  distanceKm,
  flightDuration,
  frameTrack,
  globeFitZoom,
  greatCircle,
  isBehindGlobe,
  trackShape,
  type LngLat,
} from './seasonMap'

// retângulo de ~2 km (leste-oeste) por ~0,5 km (norte-sul) perto de Monza
const LON = 9.28
const LAT = 45.62
const dLon = 1000 / (Math.cos((LAT * Math.PI) / 180) * 111320)
const dLat = 250 / 110540
const WIDE: LngLat[] = [
  [LON - dLon, LAT - dLat],
  [LON + dLon, LAT - dLat],
  [LON + dLon, LAT + dLat],
  [LON - dLon, LAT + dLat],
]

describe('distâncias na esfera', () => {
  it('mede ângulo e quilômetros', () => {
    expect(angularDistance([0, 0], [90, 0])).toBeCloseTo(90)
    expect(angularDistance([10, 20], [10, 20])).toBe(0)
    expect(distanceKm([0, 0], [0, 1])).toBeCloseTo(111.2, 0)
  })

  it('esconde o que está atrás do globo', () => {
    expect(isBehindGlobe([0, 0], [170, 0], 5)).toBe(true)
    expect(isBehindGlobe([0, 0], [85, 0], 5)).toBe(false)
    expect(isBehindGlobe([0, 0], [85, 0], 1.5)).toBe(true) // globo inteiro: a borda some antes
  })
})

describe('greatCircle', () => {
  it('começa e termina nos pontos dados', () => {
    const arc = greatCircle([144.97, -37.85], [121.22, 31.34], 32)
    expect(arc).toHaveLength(33)
    expect(arc[0][0]).toBeCloseTo(144.97)
    expect(arc[0][1]).toBeCloseTo(-37.85)
    expect(arc[32][0]).toBeCloseTo(121.22)
    expect(arc[32][1]).toBeCloseTo(31.34)
  })

  it('não salta 360° ao cruzar o antimeridiano', () => {
    const arc = greatCircle([-115.17, 36.11], [144.97, -37.85])
    for (let i = 1; i < arc.length; i++) expect(Math.abs(arc[i][0] - arc[i - 1][0])).toBeLessThan(20)
  })

  it('aguenta dois pontos iguais', () => {
    const arc = greatCircle([10, 10], [10, 10], 4)
    expect(arc.every(([lon, lat]) => Math.abs(lon - 10) < 1e-9 && Math.abs(lat - 10) < 1e-9)).toBe(true)
  })
})

describe('trackShape e frameTrack', () => {
  it('acha o eixo comprido do traçado', () => {
    const shape = trackShape(WIDE)!
    expect(shape.azimuth).toBeCloseTo(90, 0) // leste-oeste
    expect(trackShape(WIDE.slice(0, 2))).toBeNull()
  })

  it('deita a pista em tela larga e a põe em pé em tela alta', () => {
    const shape = trackShape(WIDE)!
    expect(Math.abs(frameTrack(shape, 1200, 500).bearing)).toBeLessThan(1)
    expect(Math.abs(frameTrack(shape, 340, 500).bearing)).toBeCloseTo(90, 0)
  })

  it('o zoom faz a pista caber na largura disponível', () => {
    const shape = trackShape(WIDE)!
    const cam = frameTrack(shape, 1000, 600)
    const metersPerPx = (40075016.686 * Math.cos((LAT * Math.PI) / 180)) / (512 * 2 ** cam.zoom)
    expect(2000 / metersPerPx).toBeCloseTo(1000, -1)
    expect(cam.center[0]).toBeCloseTo(LON, 4)
    expect(cam.center[1]).toBeCloseTo(LAT, 4)
  })

  it('limita o zoom em pistas minúsculas', () => {
    const tiny: LngLat[] = [
      [LON, LAT],
      [LON + 1e-6, LAT],
      [LON, LAT + 1e-6],
    ]
    expect(frameTrack(trackShape(tiny)!, 800, 600).zoom).toBe(16.6)
  })
})

describe('globeFitZoom e flightDuration', () => {
  it('o globo cabe na menor dimensão', () => {
    const z = globeFitZoom(1400, 500)
    expect((512 * 2 ** z) / Math.PI).toBeCloseTo(500 * 0.92)
  })

  it('voos curtos e longos ficam entre 1,4 s e 3,2 s', () => {
    expect(flightDuration(0)).toBe(1400)
    expect(flightDuration(300)).toBeGreaterThan(1400)
    expect(flightDuration(300)).toBeLessThan(flightDuration(6000))
    expect(flightDuration(20000)).toBe(3200)
  })
})
