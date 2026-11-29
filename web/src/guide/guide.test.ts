import { describe, expect, it } from 'vitest'
import { parseRoute, routeHref } from '../lib/route'
import { SCENES, _simulateCar } from './scenes'
import { TOPICS, stepAt, topicById } from './topics'
import { PHOTO_ASPECT, WHEEL_CONTROLS, markPosition, nearestControl, zoomTo } from './wheel'
import indexJson from '../../../data/index.json?raw'

const index = JSON.parse(indexJson) as {
  sessions: { path: string }[]
}

describe('temas do Guia', () => {
  it('cada tema tem id único, animação e etapas em ordem dentro da duração', () => {
    expect(new Set(TOPICS.map((t) => t.id)).size).toBe(TOPICS.length)
    for (const t of TOPICS) {
      expect(SCENES[t.id], t.id).toBeTypeOf('function')
      expect(t.steps[0].t).toBe(0)
      t.steps.forEach((s, i) => {
        expect(s.t).toBeLessThan(t.duration)
        if (i) expect(s.t).toBeGreaterThan(t.steps[i - 1].t)
      })
    }
  })

  it('"Na prática" leva a uma sessão que existe nos dados, e o link volta igual', () => {
    for (const t of TOPICS) {
      const { route } = t.practice
      expect(index.sessions.some((s) => s.path === route.path), `${t.id}: ${route.path}`).toBe(true)
      expect(parseRoute(routeHref(route))).toEqual({ ...route, tab: route.tab ?? 'results' })
    }
  })

  it('etapa atual pelo tempo da animação', () => {
    const t = topicById('pit-stop')!
    expect(stepAt(t, 0)).toBe(0)
    expect(stepAt(t, 3.4)).toBe(1)
    expect(stepAt(t, 17)).toBe(t.steps.length - 1)
  })
})

describe('simulação do pit stop', () => {
  it('A para primeiro, perde a posição e volta na frente depois da parada de B (undercut)', () => {
    const P = 983 // comprimento da pista oval da cena
    const pIn = 1 - 90 / P
    const pOut = 90 / P
    const A = _simulateCar(0, 2, pIn, pOut, 18)
    const B = _simulateCar(0.07, 9.5, pIn, pOut, 18)
    const dist = (f: { lap: number; p: number }) => f.lap + f.p
    expect(dist(B[60])).toBeGreaterThan(dist(A[60])) // começo: B na frente
    expect(A.some((f) => f.stopped)).toBe(true)
    expect(dist(B[8 * 60])).toBeGreaterThan(dist(A[8 * 60])) // depois da parada de A: B ainda na frente
    expect(dist(A[A.length - 1])).toBeGreaterThan(dist(B[B.length - 1])) // fim: A na frente
  })
})

describe('volante', () => {
  it('comandos com id único e dentro da foto', () => {
    expect(new Set(WHEEL_CONTROLS.map((c) => c.id)).size).toBe(WHEEL_CONTROLS.length)
    for (const c of WHEEL_CONTROLS) {
      for (const v of [c.x, c.y, ...markPosition(c)]) {
        expect(v).toBeGreaterThan(0)
        expect(v).toBeLessThan(100)
      }
      expect(c.what && c.does && c.example).toBeTruthy()
    }
  })

  it('toque escolhe o comando mais perto e ignora áreas vazias', () => {
    const W = 900
    const H = W / PHOTO_ASPECT
    for (const c of WHEEL_CONTROLS) {
      expect(nearestControl((c.x / 100) * W, (c.y / 100) * H, W, H, 30), c.id).toBe(c.id)
    }
    expect(nearestControl(450, 600, W, H, 30)).toBeNull() // embaixo do volante
  })

  it('o zoom deixa a foto cobrindo o palco e o comando à vista', () => {
    const W = 1000
    const H = W / PHOTO_ASPECT
    for (const c of WHEEL_CONTROLS) {
      const z = zoomTo(c, W, H, false)
      expect(z.x).toBeLessThanOrEqual(0)
      expect(z.x).toBeGreaterThanOrEqual(W - W * z.scale)
      expect(z.cx).toBeGreaterThanOrEqual(0)
      expect(z.cx).toBeLessThanOrEqual(W)
      expect(z.cy).toBeGreaterThanOrEqual(0)
      expect(z.cy).toBeLessThanOrEqual(H)
    }
  })
})
