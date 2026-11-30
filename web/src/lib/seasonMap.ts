// Geometria do mapa da temporada (tela Calendário): rota entre as rodadas, enquadramento
// de cada traçado e duração do voo da câmera. Funções puras, sem MapLibre.

export type LngLat = [number, number] // [lon, lat]

const RAD = Math.PI / 180
const EARTH_KM = 6371
const EQUATOR_M = 40075016.686
const TILE_PX = 512 // o MapLibre usa um mundo de 512·2^zoom px

/** Ângulo (graus) entre dois pontos da esfera, visto do centro da Terra. */
export function angularDistance(a: LngLat, b: LngLat): number {
  const cos =
    Math.sin(a[1] * RAD) * Math.sin(b[1] * RAD) + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((a[0] - b[0]) * RAD)
  return Math.acos(Math.max(-1, Math.min(1, cos))) / RAD
}

export const distanceKm = (a: LngLat, b: LngLat) => angularDistance(a, b) * RAD * EARTH_KM

/** Arco de círculo máximo de a até b, com a longitude contínua (sem saltos de 360° no antimeridiano). */
export function greatCircle(a: LngLat, b: LngLat, steps = 64): LngLat[] {
  const toV = ([lon, lat]: LngLat) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)]
  const va = toV(a)
  const vb = toV(b)
  const w = Math.acos(Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]))
  const s = Math.sin(w) || 1
  const out: LngLat[] = []
  let prev: number | null = null
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const k1 = w ? Math.sin((1 - t) * w) / s : 1 - t
    const k2 = w ? Math.sin(t * w) / s : t
    const v = [0, 1, 2].map((j) => k1 * va[j] + k2 * vb[j])
    let lon = Math.atan2(v[1], v[0]) / RAD
    const lat = Math.atan2(v[2], Math.hypot(v[0], v[1])) / RAD
    if (prev != null) {
      while (lon - prev > 180) lon -= 360
      while (prev - lon > 180) lon += 360
    }
    out.push([lon, lat])
    prev = lon
  }
  return out
}

/** Um ponto fica atrás do globo quando está a mais de ~90° do centro da vista. Com o globo
 * inteiro na tela (zoom baixo) a borda some antes, então o limite é menor. */
export function isBehindGlobe(center: LngLat, point: LngLat, zoom: number): boolean {
  return angularDistance(center, point) > (zoom < 3 ? 80 : 89)
}

/** Zoom em que o globo inteiro cabe na área livre (diâmetro ≈ 512·2^z/π px). */
export function globeFitZoom(width: number, height: number): number {
  return Math.log2((Math.max(1, Math.min(width * 0.86, height * 0.92)) * Math.PI) / TILE_PX)
}

export interface TrackShape {
  center: LngLat
  /** pontos em metros a partir do centro: [leste, norte] */
  xy: [number, number][]
  /** metros por grau de longitude e de latitude, no centro */
  kx: number
  ky: number
  /** direção do eixo mais comprido do traçado, em graus a partir do norte (0 a 180) */
  azimuth: number
}

export function trackShape(coords: LngLat[]): TrackShape | null {
  if (coords.length < 3) return null
  const lon0 = coords.reduce((s, p) => s + p[0], 0) / coords.length
  const lat0 = coords.reduce((s, p) => s + p[1], 0) / coords.length
  const kx = Math.cos(lat0 * RAD) * 111320
  const ky = 110540
  const xy = coords.map(([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * ky] as [number, number])
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const [x, y] of xy) {
    sxx += x * x
    syy += y * y
    sxy += x * y
  }
  const phi = (0.5 * Math.atan2(2 * sxy, sxx - syy)) / RAD // eixo principal, a partir do leste, anti-horário
  const azimuth = (((90 - phi) % 180) + 180) % 180
  return { center: [lon0, lat0], xy, kx, ky, azimuth }
}

export interface Camera {
  center: LngLat
  zoom: number
  bearing: number
}

/**
 * Câmera que mostra o traçado inteiro numa área livre de `width` x `height` px, com o eixo mais
 * comprido da pista deitado na horizontal (tela larga) ou em pé (tela alta).
 * `pitchFactor` encolhe a altura aparente, como a câmera inclinada faz.
 */
export function frameTrack(shape: TrackShape, width: number, height: number, pitchFactor = 0.92, maxZoom = 16.6): Camera {
  let bearing = width >= height ? shape.azimuth - 90 : shape.azimuth
  if (bearing > 90) bearing -= 180
  if (bearing <= -90) bearing += 180
  const cb = Math.cos(bearing * RAD)
  const sb = Math.sin(bearing * RAD)
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (const [x, y] of shape.xy) {
    const sx = x * cb - y * sb // na tela: direita
    const sy = x * sb + y * cb // na tela: cima
    x0 = Math.min(x0, sx)
    x1 = Math.max(x1, sx)
    y0 = Math.min(y0, sy)
    y1 = Math.max(y1, sy)
  }
  const metersPerPx = Math.max((x1 - x0) / Math.max(1, width), ((y1 - y0) * pitchFactor) / Math.max(1, height), 0.01)
  const zoom = Math.log2((EQUATOR_M * Math.cos(shape.center[1] * RAD)) / (TILE_PX * metersPerPx))
  const mx = (x0 + x1) / 2
  const my = (y0 + y1) / 2
  const x = mx * cb + my * sb
  const y = -mx * sb + my * cb
  return {
    center: [shape.center[0] + x / shape.kx, shape.center[1] + y / shape.ky],
    zoom: Math.min(zoom, maxZoom),
    bearing: Math.round(bearing * 10) / 10,
  }
}

/** Duração do voo da câmera (ms): ~1,4 s entre pistas vizinhas, no máximo 3,2 s cruzando o mundo. */
export function flightDuration(km: number): number {
  return Math.round(Math.min(3200, Math.max(1400, 1100 + 260 * Math.log2(1 + Math.max(0, km) / 20))))
}
