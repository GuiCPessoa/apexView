// Animações do Guia, desenhadas em SVG puro. Cada cena recebe o <svg> (viewBox 480×300) e devolve
// `update(t)`, chamada a cada quadro com o tempo em segundos (0 até a duração do tema).
// São ilustrações e simulações: os números servem para mostrar a ideia, não para medir uma corrida.
import { locale, t as tr } from '../lib/i18n'

export type Scene = (svg: SVGSVGElement) => (t: number) => void

const NS = 'http://www.w3.org/2000/svg'
type Attrs = Record<string, string | number>

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, parent?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
  parent?.appendChild(e)
  return e
}
function txt(parent: Element, x: number, y: number, s: string, attrs: Attrs = {}): SVGTextElement {
  const t = el('text', { x, y, ...attrs }, parent)
  t.textContent = s
  return t
}
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const lerp = (a: number, b: number, k: number) => a + (b - a) * clamp(k)
const ease = (k: number) => {
  k = clamp(k)
  return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
}
/** Número com as casas decimais fixas e a vírgula ou o ponto do idioma do site. */
const num = (v: number, digits: number) => v.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false })
const C = { text: '#ececf0', muted: '#8b8b97', line: '#2a2a33', accent: '#e10600', A: '#f97316', B: '#60a5fa', green: '#34d399', yellow: '#f5c84c' }
const label = (parent: Element, x: number, y: number, s: string) =>
  txt(parent, x, y, s, { 'font-size': 9.5, 'font-weight': 700, fill: C.muted, 'letter-spacing': '.08em' })

interface Pt {
  x: number
  y: number
}

/** Pista oval usada em dois temas; `at(p)` dá o ponto na fração `p` da volta (0 = linha de chegada). */
function oval(svg: SVGSVGElement) {
  const d = 'M120,230 L360,230 A80,80 0 0 0 360,70 L120,70 A80,80 0 0 0 120,230 Z'
  const track = el('path', { d, fill: 'none', stroke: '#1d1d24', 'stroke-width': 30, 'stroke-linejoin': 'round' }, svg)
  el('path', { d, fill: 'none', stroke: '#2f2f39', 'stroke-width': 1.5 }, svg)
  el('line', { x1: 240, y1: 214, x2: 240, y2: 246, stroke: '#fff', 'stroke-width': 3, 'stroke-dasharray': '4 3' }, svg)
  const P = track.getTotalLength()
  const at = (p: number): Pt => track.getPointAtLength(((((p + 120 / P) % 1) + 1) % 1) * P)
  return { P, at }
}
function car(parent: Element, color: string, name?: string): SVGGElement {
  const g = el('g', {}, parent)
  el('circle', { r: 8.5, fill: color, stroke: '#0a0a0c', 'stroke-width': 2 }, g)
  if (name) txt(g, 0, 3.5, name, { 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 900, fill: '#0a0a0c' })
  return g
}
const place = (g: Element, pt: Pt) => g.setAttribute('transform', `translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)})`)
const fade = (e: SVGElement | HTMLElement, o: number) => (e.style.opacity = String(o))

// ---------------- fim de semana: a classificação real de Las Vegas ----------------
const LV_QUALI_ORDER: [string, string][] = [
  ['ANT', '#00D7B6'], ['VER', '#4781D7'], ['RUS', '#00D7B6'], ['NOR', '#F47600'], ['HAD', '#4781D7'], ['LIN', '#6C98FF'],
  ['PIA', '#F47600'], ['LAW', '#6C98FF'], ['GAS', '#00A1E8'], ['COL', '#00A1E8'], ['LEC', '#ED1131'], ['HAM', '#ED1131'],
  ['HUL', '#F50537'], ['SAI', '#1868DB'], ['BOR', '#F50537'], ['ALB', '#1868DB'], ['CAM', '#9C9FA2'], ['PER', '#909090'],
  ['ALO', '#229971'], ['STR', '#229971'], ['BOT', '#909090'], ['BEA', '#9C9FA2'],
]

const weekend: Scene = (svg) => {
  const days: [string, string[], number][] = [
    [tr('SEX', 'FRI'), [tr('TL1', 'FP1'), tr('TL2', 'FP2')], 0],
    [tr('SÁB', 'SAT'), [tr('TL3', 'FP3'), tr('CLASSIFICAÇÃO', 'QUALIFYING')], 3],
    [tr('DOM', 'SUN'), [tr('CORRIDA', 'RACE')], 99],
  ]
  const pills: { r: SVGRectElement; t: SVGTextElement; from: number }[] = []
  let x = 14
  for (const [d, ss, from] of days) {
    label(svg, x, 22, d)
    let px = x + 30
    for (const s of ss) {
      const w = s.length * 6.2 + 16
      const r = el('rect', { x: px, y: 10, width: w, height: 18, rx: 9, fill: '#1a1a20', stroke: C.line }, svg)
      const t = txt(svg, px + w / 2, 23, s, { 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700, fill: C.muted })
      pills.push({ r, t, from })
      px += w + 4
    }
    x = px + 12
  }
  const title = txt(svg, 14, 50, '', { 'font-size': 12, 'font-weight': 700, fill: C.text })
  const rows = LV_QUALI_ORDER.map(([d, c], i) => {
    const col = i < 11 ? 0 : 1
    const g = el('g', { class: 'fade', transform: `translate(${14 + col * 236},${62 + (i % 11) * 21})` }, svg)
    txt(g, 16, 13, String(i + 1), { 'text-anchor': 'end', 'font-size': 10.5, 'font-weight': 700, fill: C.muted })
    el('rect', { x: 22, y: 3, width: 4, height: 13, rx: 2, fill: c }, g)
    txt(g, 32, 13.5, d, { 'font-size': 11, 'font-weight': 700, fill: C.text })
    const bar = el('rect', { x: 64, y: 6, width: 0, height: 7, rx: 3.5, fill: c, opacity: 0.55 }, g)
    const tag = txt(g, 210, 13.5, '', { 'text-anchor': 'end', 'font-size': 9.5, 'font-weight': 900 })
    return { g, bar, tag, i }
  })
  const pole = el('rect', { x: 10, y: 60, width: 222, height: 21, rx: 5, fill: 'none', stroke: C.yellow, 'stroke-width': 2, opacity: 0 }, svg)
  const poleTxt = txt(svg, 236, 290, '', { 'font-size': 11, 'font-weight': 900, fill: C.yellow })
  return (t) => {
    for (const p of pills) {
      const on = t >= p.from && !(p.from === 0 && t >= 3)
      p.r.setAttribute('fill', on ? C.accent : '#1a1a20')
      p.r.setAttribute('stroke', on ? C.accent : C.line)
      p.t.setAttribute('fill', on ? '#fff' : C.muted)
    }
    title.textContent =
      t < 6
        ? tr('Classificação de Las Vegas 2026 · 22 carros', 'Las Vegas 2026 qualifying · 22 cars')
        : t < 9.5
          ? tr('Q1 · 22 carros · 18 minutos', 'Q1 · 22 cars · 18 minutes')
          : t < 13
            ? tr('Q2 · 16 carros · 15 minutos', 'Q2 · 16 cars · 15 minutes')
            : tr('Q3 · 10 carros · 12 minutos', 'Q3 · 10 cars · 12 minutes')
    for (const r of rows) {
      r.bar.setAttribute('width', String((120 - r.i * 3.2) * ease((t - 4 - r.i * 0.05) / 1.5)))
      const outQ1 = t >= 6 && r.i >= 16
      const outQ2 = t >= 9.5 && r.i >= 10 && r.i < 16
      fade(r.g, t < 3 ? 0.35 : outQ1 || outQ2 ? 0.28 : 1)
      r.tag.textContent = outQ1 ? tr('FORA NO Q1', 'OUT IN Q1') : outQ2 ? tr('FORA NO Q2', 'OUT IN Q2') : t >= 13 && r.i < 10 ? 'Q3' : ''
      r.tag.setAttribute('fill', outQ1 || outQ2 ? '#f87171' : C.green)
    }
    pole.setAttribute('opacity', t >= 13.5 ? '1' : '0')
    poleTxt.textContent = t >= 13.5 ? 'POLE: ANT 1:33.893' : ''
  }
}

// ---------------- pneus: tempo de volta de cada composto ----------------
const tyres: Scene = (svg) => {
  const X = (lap: number) => 60 + (lap - 1) * (380 / 24)
  const Y = (s: number) => 250 - (s - 89.6) * (190 / 6.2)
  for (let s = 90; s <= 95; s++) {
    el('line', { x1: 60, x2: 440, y1: Y(s), y2: Y(s), stroke: C.line }, svg)
    txt(svg, 52, Y(s) + 3.5, `+${s - 90} s`, { 'text-anchor': 'end', 'font-size': 9.5, fill: C.muted })
  }
  txt(svg, 60, 50, tr('tempo de volta · mais baixo é mais rápido', 'lap time · lower is faster'), { 'font-size': 10.5, fill: C.muted })
  for (const l of [1, 5, 10, 15, 20, 25]) txt(svg, X(l), 268, `${tr('V', 'L')}${l}`, { 'text-anchor': 'middle', 'font-size': 9.5, fill: C.muted })
  const models = [
    { k: 'S', color: '#e8002d', f: (l: number) => 90 + 0.16 * l + 0.012 * l * l, rate: 1 },
    { k: 'M', color: '#f5c400', f: (l: number) => 90.55 + 0.07 * l + 0.005 * l * l, rate: 0.55 },
    { k: 'H', color: '#e8e8ee', f: (l: number) => 91.2 + 0.03 * l, rate: 0.25 },
  ].map((m, i) => {
    const path = el('path', { fill: 'none', stroke: m.color, 'stroke-width': 3, 'stroke-linecap': 'round', class: 'fade' }, svg)
    const icon = el('g', { transform: `translate(${300 + i * 50},14)`, class: 'fade' }, svg)
    el('circle', { cx: 10, cy: 10, r: 9, fill: 'none', stroke: m.color, 'stroke-width': 3.5 }, icon)
    txt(icon, 10, 13.5, m.k, { 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 900, fill: m.color })
    const wear = el('rect', { x: 24, y: 6, width: 0, height: 8, rx: 2, fill: m.color, opacity: 0.6 }, icon)
    el('rect', { x: 24, y: 6, width: 20, height: 8, rx: 2, fill: 'none', stroke: '#3a3a44' }, icon)
    return { ...m, path, icon, wear }
  })
  const cross = el('g', { class: 'fade' }, svg)
  el('circle', { cx: X(6), cy: Y(models[2].f(6)), r: 7, fill: 'none', stroke: C.green, 'stroke-width': 2 }, cross)
  txt(cross, X(6) + 10, Y(models[2].f(6)) + 24, tr('aqui o duro já é mais rápido', 'here the hard is already faster'), { 'font-size': 10.5, 'font-weight': 700, fill: C.green })
  return (t) => {
    const upto = 1 + 24 * clamp((t - 2.5) / 10)
    models.forEach((m, i) => {
      let d = ''
      for (let l = 1; l <= upto; l += 0.25) d += `${d ? 'L' : 'M'}${X(l).toFixed(1)},${Y(m.f(l)).toFixed(1)}`
      m.path.setAttribute('d', d)
      const focus = t < 3 ? true : t < 10 ? i === 0 : i === 2
      fade(m.path, focus ? 1 : 0.22)
      fade(m.icon, focus ? 1 : 0.35)
      m.wear.setAttribute('width', String(20 * clamp(((upto - 1) / 24) * m.rate)))
    })
    fade(cross, t >= 6.5 && t < 10.5 ? 1 : 0)
  }
}

// ---------------- pit stop: o undercut numa pista oval ----------------
interface SimFrame {
  lap: number
  p: number
  inPit: boolean
  f: number
  stopped?: boolean
}

/** Trajetória de um carro, 60 quadros por segundo, com uma parada depois de `pitAfter` segundos. */
function simulateCar(start: number, pitAfter: number, pIn: number, pOut: number, seconds: number): SimFrame[] {
  const out: SimFrame[] = []
  const win = 1 - pIn + pOut
  const v = 0.25
  let lap = 0
  let p = start
  let pitting = false
  let stop = 0
  let fresh = false
  let done = false
  for (let i = 0; i <= seconds * 60; i++) {
    const t = i / 60
    let inPit = false
    let f = 0
    const rel = p >= pIn ? p - pIn : p < pOut ? p + 1 - pIn : null
    if (!done && rel != null && t >= pitAfter && (pitting || rel < 0.02)) pitting = true
    if (pitting && rel != null) {
      inPit = true
      f = rel / win
      if (f > 0.5 && stop < 1.0) {
        stop += 1 / 60
        out.push({ lap, p, inPit, f: 0.5, stopped: true })
        continue
      }
    } else if (pitting && rel == null) {
      pitting = false
      done = true
      fresh = true
    }
    p += (inPit ? v * 0.45 : fresh ? v * 1.1 : v) / 60
    if (p >= 1) {
      p -= 1
      lap++
    }
    out.push({ lap, p, inPit, f })
  }
  return out
}

const pitStop: Scene = (svg) => {
  const { P, at } = oval(svg)
  const pit = el('path', { d: 'M150,230 C168,262 178,262 200,262 L280,262 C302,262 312,262 330,230', fill: 'none', stroke: '#26262e', 'stroke-width': 12, 'stroke-linecap': 'round' }, svg)
  const PL = pit.getTotalLength()
  el('rect', { x: 232, y: 254, width: 16, height: 16, rx: 3, fill: 'none', stroke: C.yellow, 'stroke-width': 1.5 }, svg)
  txt(svg, 240, 288, 'BOX', { 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700, fill: C.yellow })
  const pIn = 1 - 90 / P
  const pOut = 90 / P
  const A = simulateCar(0, 2, pIn, pOut, 18)
  const B = simulateCar(0.07, 9.5, pIn, pOut, 18)
  const ga = car(svg, C.A, 'A')
  const gb = car(svg, C.B, 'B')
  const board = el('g', { transform: 'translate(14,12)' }, svg)
  el('rect', { width: 128, height: 48, rx: 8, fill: '#0d0d10', stroke: C.line }, board)
  const l1 = txt(board, 10, 20, '', { 'font-size': 12, 'font-weight': 900 })
  const l2 = txt(board, 10, 38, '', { 'font-size': 12, 'font-weight': 900 })
  const note = txt(svg, 240, 150, '', { 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: C.text })
  const pos = (s: SimFrame): Pt => (s.inPit ? pit.getPointAtLength(clamp(s.f) * PL) : at(s.p))
  return (t) => {
    const i = Math.max(0, Math.min(A.length - 1, Math.round(t * 60)))
    const a = A[i]
    const b = B[i]
    place(ga, pos(a))
    place(gb, pos(b))
    const aAhead = a.lap + a.p > b.lap + b.p + 0.0001
    const [first, second] = aAhead ? [['A', C.A], ['B', C.B]] : [['B', C.B], ['A', C.A]]
    l1.textContent = `${tr('1º', 'P1')}  ${first[0]}`
    l1.setAttribute('fill', first[1])
    l2.textContent = `${tr('2º', 'P2')}  ${second[0]}`
    l2.setAttribute('fill', second[1])
    note.textContent = a.stopped
      ? tr('A parado: troca dos 4 pneus', 'A stopped: all 4 tyres changed')
      : b.stopped
        ? tr('B parado: troca dos 4 pneus', 'B stopped: all 4 tyres changed')
        : a.inPit
          ? tr('A no pit lane (80 km/h)', 'A in the pit lane (80 km/h)')
          : b.inPit
            ? tr('B no pit lane (80 km/h)', 'B in the pit lane (80 km/h)')
            : t > 6.5 && t < 11
              ? tr('A, de pneu novo, tira a diferença', 'A, on fresh tyres, closes the gap')
              : t > 15
                ? tr('A passou sem ultrapassar na pista', 'A got ahead without passing on track')
                : ''
  }
}

// ---------------- carro de 2026: asas ativas e energia ----------------
const car2026: Scene = (svg) => {
  const segs: [string, number][] = [
    [tr('RETA', 'STRAIGHT'), 260],
    [tr('FREADA', 'BRAKING'), 90],
    [tr('CURVA', 'CORNER'), 90],
  ]
  let x = 20
  for (const [s, w] of segs) {
    el('rect', { x, y: 14, width: w - 4, height: 18, rx: 4, fill: '#1a1a20', stroke: C.line }, svg)
    txt(svg, x + (w - 4) / 2, 27, s, { 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 700, fill: C.muted })
    x += w
  }
  const dot = el('circle', { r: 5, cy: 23, fill: C.accent }, svg)
  const body = el('g', { transform: 'translate(0,8)' }, svg)
  el('path', { d: 'M78,186 L120,176 L190,170 L220,150 L262,146 L292,160 L360,162 L392,170 L392,186 Z', fill: '#2a2a33', stroke: '#3a3a44' }, body)
  el('path', { d: 'M232,150 Q246,138 262,146', fill: 'none', stroke: C.accent, 'stroke-width': 3 }, body)
  for (const cx of [128, 352]) {
    el('circle', { cx, cy: 188, r: 19, fill: '#111114', stroke: '#3a3a44', 'stroke-width': 3 }, body)
    el('circle', { cx, cy: 188, r: 6, fill: '#3a3a44' }, body)
  }
  el('rect', { x: 56, y: 192, width: 52, height: 5, rx: 2, fill: '#3a3a44' }, body)
  const fFlap = el('rect', { x: 60, y: 182, width: 42, height: 5, rx: 2, fill: C.A }, body)
  el('rect', { x: 368, y: 120, width: 6, height: 50, fill: '#3a3a44' }, body)
  el('rect', { x: 362, y: 116, width: 46, height: 6, rx: 2, fill: '#3a3a44' }, body)
  const rFlap = el('rect', { x: 364, y: 104, width: 42, height: 6, rx: 2, fill: C.A }, body)
  const wingTxt = txt(svg, 240, 120, '', { 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: C.A })
  const air = [...Array(7)].map((_, i) =>
    el('line', { y1: 70 + i * 22, y2: 70 + i * 22, stroke: '#60a5fa', 'stroke-width': 1.5, opacity: 0.35, 'stroke-linecap': 'round' }, svg),
  )
  const eg = el('g', { transform: 'translate(20,236)' }, svg)
  label(eg, 0, 10, tr('COMBUSTÃO', 'COMBUSTION'))
  label(eg, 0, 34, tr('ELÉTRICO', 'ELECTRIC'))
  el('rect', { x: 76, y: 2, width: 150, height: 10, rx: 3, fill: '#1a1a20' }, eg)
  const comb = el('rect', { x: 76, y: 2, width: 0, height: 10, rx: 3, fill: '#fb923c' }, eg)
  el('rect', { x: 76, y: 26, width: 150, height: 10, rx: 3, fill: '#1a1a20' }, eg)
  const elec = el('rect', { x: 76, y: 26, width: 0, height: 10, rx: 3, fill: '#22d3ee' }, eg)
  const elTxt = txt(eg, 234, 35, '', { 'font-size': 10.5, 'font-weight': 700, fill: '#22d3ee' })
  const bat = el('g', { transform: 'translate(330,232)' }, svg)
  el('rect', { width: 110, height: 30, rx: 5, fill: 'none', stroke: '#55555f', 'stroke-width': 2 }, bat)
  el('rect', { x: 110, y: 9, width: 6, height: 12, rx: 2, fill: '#55555f' }, bat)
  const lvl = el('rect', { x: 4, y: 4, width: 0, height: 22, rx: 3, fill: '#22d3ee' }, bat)
  const batTxt = txt(bat, 55, 46, '', { 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: C.muted })
  const spd = txt(svg, 460, 70, '', { 'text-anchor': 'end', 'font-size': 26, 'font-weight': 900, 'font-style': 'italic', fill: C.text })
  txt(svg, 460, 84, 'km/h', { 'text-anchor': 'end', 'font-size': 10, fill: C.muted })
  return (t) => {
    dot.setAttribute('cx', String(t < 7 ? lerp(24, 270, t / 7) : t < 10 ? lerp(280, 366, (t - 7) / 3) : lerp(370, 456, (t - 10) / 4)))
    const open = t < 7 ? ease(t / 0.8) : 1 - ease((t - 7) / 0.6)
    fFlap.setAttribute('transform', `rotate(${lerp(-14, 0, open)} 81 184)`)
    rFlap.setAttribute('transform', `rotate(${lerp(-28, 0, open)} 385 107)`)
    wingTxt.textContent =
      t < 7 ? tr('asas abertas: menos resistência', 'wings open: less drag') : t >= 10 ? tr('asas fechadas: carro grudado no chão', 'wings closed: car pressed into the ground') : ''
    wingTxt.setAttribute('fill', t < 7 ? C.A : C.green)
    const speed = t < 7 ? lerp(240, 335, t / 7) : t < 10 ? lerp(335, 120, ease((t - 7) / 2.5)) : lerp(120, 165, (t - 10) / 4)
    spd.textContent = String(Math.round(speed))
    air.forEach((l, i) => {
      const off = (t * speed * 0.9 + i * 70) % 520
      l.setAttribute('x1', String(470 - off))
      l.setAttribute('x2', String(470 - off + 20 + speed / 8))
    })
    comb.setAttribute('width', String(t < 7 || t >= 11 ? 150 * 0.52 : 0))
    const deploy = t >= 3.5 && t < 7
    const regen = t >= 7 && t < 10
    elec.setAttribute('width', String(150 * (deploy ? 0.48 : regen ? 0.3 : t < 3.5 ? 0.2 : 0.25)))
    elec.setAttribute('fill', regen ? C.green : '#22d3ee')
    elTxt.textContent = deploy ? tr('empurrando', 'deploying') : regen ? tr('⟲ recarregando', '⟲ recharging') : ''
    elTxt.setAttribute('fill', regen ? C.green : '#22d3ee')
    const level = t < 3.5 ? 0.8 - t * 0.02 : t < 7 ? 0.73 - (t - 3.5) * 0.12 : t < 10 ? 0.31 + (t - 7) * 0.12 : 0.67 - (t - 10) * 0.02
    lvl.setAttribute('width', String(102 * level))
    lvl.setAttribute('fill', regen ? C.green : '#22d3ee')
    batTxt.textContent = `${tr('bateria', 'battery')} ${Math.round(level * 100)}%`
  }
}

// ---------------- bandeiras e safety car ----------------
const flags: Scene = (svg) => {
  const { at } = oval(svg)
  const sector = el('path', { d: 'M360,70 A80,80 0 0 1 438,130', fill: 'none', stroke: C.yellow, 'stroke-width': 30, class: 'fade' }, svg)
  const stopped = el('circle', { cx: 420, cy: 92, r: 7, fill: '#55555f', stroke: '#0a0a0c', 'stroke-width': 2, class: 'fade' }, svg)
  const cars = ['#4781D7', '#F47600', '#00D7B6', '#ED1131', '#F47600', '#00D7B6', '#6C98FF', '#229971'].map((c) => car(svg, c))
  const sc = el('g', { opacity: 0 }, svg)
  el('rect', { x: -13, y: -8, width: 26, height: 16, rx: 4, fill: C.yellow, stroke: '#0a0a0c', 'stroke-width': 2 }, sc)
  txt(sc, 0, 4, 'SC', { 'text-anchor': 'middle', 'font-size': 9.5, 'font-weight': 900, fill: '#0a0a0c' })
  const chip = el('g', { transform: 'translate(14,12)' }, svg)
  const chipBg = el('rect', { width: 132, height: 26, rx: 6 }, chip)
  const chipTxt = txt(chip, 66, 17.5, '', { 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 900, fill: '#0a0a0c' })
  const gapTxt = txt(svg, 240, 152, '', { 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: C.text })
  // posição do líder em função do tempo (mais devagar atrás do safety car)
  const leadAt = (t: number) => 0.1 + 0.2 * Math.min(t, 6) + 0.12 * clamp(t - 6, 0, 6.5) + 0.2 * Math.max(0, t - 12.5)
  return (t) => {
    const lead = leadAt(t)
    const slow = t >= 6 && t < 12.5
    const gap = t < 6 ? 0.06 : t < 10 ? lerp(0.06, 0.017, ease((t - 6) / 4)) : t < 12.5 ? 0.017 : lerp(0.017, 0.03, (t - 12.5) / 3.5)
    cars.forEach((g, i) => place(g, at(lead - i * gap)))
    sc.setAttribute('opacity', slow ? '1' : '0')
    if (slow) place(sc, at(lead + 0.035))
    const yellow = t >= 3 && t < 6
    fade(sector, yellow ? 0.35 : 0)
    fade(stopped, t >= 3 && t < 9 ? 1 : 0)
    const [bg, text] = slow ? [C.yellow, 'SAFETY CAR'] : yellow ? [C.yellow, tr('AMARELA', 'YELLOW')] : [C.green, tr('VERDE', 'GREEN')]
    chipBg.setAttribute('fill', bg)
    chipTxt.textContent = text
    gapTxt.textContent = `${tr('do 1º ao 8º', 'P1 to P8')}: ${(gap * 7 * 90).toFixed(0)} s`
  }
}

// ---------------- ultrapassagem: ar sujo, vácuo e energia extra ----------------
const overtake: Scene = (svg) => {
  el('rect', { x: 0, y: 140, width: 480, height: 100, fill: '#16161b' }, svg)
  el('line', { x1: 0, x2: 480, y1: 140, y2: 140, stroke: '#e8e8ee', 'stroke-width': 2 }, svg)
  el('line', { x1: 0, x2: 480, y1: 240, y2: 240, stroke: '#e8e8ee', 'stroke-width': 2 }, svg)
  const dashes = [...Array(12)].map(() => el('rect', { y: 188, width: 22, height: 3, fill: '#3a3a44' }, svg))
  const zone = txt(svg, 240, 268, '', { 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 900, 'letter-spacing': '.12em', fill: C.muted })
  const waves = [...Array(4)].map(() => el('path', { fill: 'none', stroke: '#f87171', 'stroke-width': 1.6, opacity: 0 }, svg))
  const streaks = [...Array(5)].map((_, i) => el('line', { stroke: '#60a5fa', 'stroke-width': 1.5, opacity: 0, y1: 193 + i * 6, y2: 193 + i * 6 }, svg))
  const racer = (color: string, name: string) => {
    const g = el('g', {}, svg)
    el('rect', { x: -24, y: -9, width: 48, height: 18, rx: 6, fill: color, stroke: '#0a0a0c', 'stroke-width': 2 }, g)
    el('rect', { x: 20, y: -13, width: 6, height: 26, rx: 2, fill: color }, g)
    el('rect', { x: -28, y: -12, width: 5, height: 24, rx: 2, fill: color }, g)
    txt(g, 0, 4, name, { 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 900, fill: '#0a0a0c' })
    return g
  }
  const a = racer(C.B, 'A')
  const b = racer(C.A, 'B')
  const boost = el('g', { opacity: 0 }, svg)
  el('rect', { x: 150, y: 96, width: 180, height: 26, rx: 6, fill: '#0f2a1f', stroke: C.green }, boost)
  txt(boost, 240, 113, tr('⚡ MODO DE ULTRAPASSAGEM', '⚡ OVERTAKE MODE'), { 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 900, fill: C.green })
  const meter = el('g', { transform: 'translate(40,22)' }, svg)
  label(meter, 0, 0, tr('DISTÂNCIA DE B PARA A', 'GAP FROM B TO A'))
  el('rect', { y: 10, width: 400, height: 12, rx: 4, fill: '#1a1a20' }, meter)
  el('line', { x1: 400 / 1.5, x2: 400 / 1.5, y1: 6, y2: 26, stroke: C.green, 'stroke-width': 2 }, meter)
  txt(meter, 400 / 1.5, 40, '1 s', { 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: C.green })
  const fill = el('rect', { y: 10, width: 0, height: 12, rx: 4, fill: C.A }, meter)
  const val = txt(meter, 400, 40, '', { 'text-anchor': 'end', 'font-size': 12, 'font-weight': 900, fill: C.text })
  return (t) => {
    const gap =
      t < 3.5 ? lerp(0.6, 0.95, t / 3.5) : t < 7 ? lerp(0.95, 0.75, (t - 3.5) / 3.5) : t < 10 ? lerp(0.75, 0.15, ease((t - 7) / 3)) : lerp(0.15, -0.35, ease((t - 10) / 3.5))
    const ax = 300
    const bx = ax - gap * 190
    const lane = t < 9.2 ? 205 : lerp(205, 170, ease((t - 9.2) / 1.2))
    a.setAttribute('transform', `translate(${ax},205)`)
    b.setAttribute('transform', `translate(${bx.toFixed(1)},${lane.toFixed(1)})`)
    const speed = t < 3.5 ? 120 : 260
    dashes.forEach((d, i) => d.setAttribute('x', String(480 - ((t * speed + i * 44) % 528))))
    zone.textContent = t < 3.5 ? tr('CURVA', 'CORNER') : t < 12 ? tr('RETA', 'STRAIGHT') : tr('FREADA', 'BRAKING')
    waves.forEach((w, i) => {
      const x0 = ax - 40 - i * 22
      w.setAttribute('d', `M${x0},191 q5,${i % 2 ? 7 : -7} 10,0 t10,0 t10,0 M${x0},219 q5,${i % 2 ? -7 : 7} 10,0 t10,0`)
      w.setAttribute('opacity', String(t < 3.5 ? 0.85 - i * 0.15 : 0))
    })
    streaks.forEach((s, i) => {
      const x1 = bx + 30
      s.setAttribute('x1', String(x1))
      s.setAttribute('x2', String(Math.max(x1, ax - 30 - i * 6)))
      s.setAttribute('opacity', t >= 3.5 && t < 9.5 ? '0.6' : '0')
    })
    boost.setAttribute('opacity', t >= 7 && t < 12 ? '1' : '0')
    const shown = Math.max(0, gap)
    fill.setAttribute('width', (400 * clamp(shown / 1.5)).toFixed(1))
    fill.setAttribute('fill', shown < 1 ? C.green : C.A)
    val.textContent = gap > 0 ? `${num(shown, 1)} ${tr('s atrás', 's behind')}` : tr('B passou!', 'B is through!')
  }
}

// ---------------- lendo a telemetria ----------------
const telemetry: Scene = (svg) => {
  const N = 200
  const X = (i: number) => 40 + (i / (N - 1)) * 420
  const corners: [number, number, number][] = [[0.18, 150, 0.025], [0.42, 210, 0.03], [0.63, 95, 0.02], [0.85, 170, 0.028]]
  const speedAt = (k: number, b: boolean) => {
    let s = 320
    for (const [c, depth, w] of corners) {
      const ww = b && c === 0.42 ? w * 1.35 : w
      const dd = b && c === 0.63 ? depth + 12 : depth
      s -= dd * Math.exp(-((k - c) ** 2) / (2 * ww * ww))
    }
    return s
  }
  const A = [...Array(N)].map((_, i) => speedAt(i / (N - 1), false))
  const B = [...Array(N)].map((_, i) => speedAt(i / (N - 1), true))
  const delta: number[] = []
  let acc = 0
  for (let i = 0; i < N; i++) {
    acc += (1 / B[i] - 1 / A[i]) * 1400
    delta.push(acc)
  }
  const final = delta[N - 1]
  const YS = (s: number) => 140 - ((s - 80) / 250) * 110
  const YD = (d: number) => 252 - (d / Math.max(0.3, final * 1.2)) * 36
  const gSpeed = el('g', { class: 'fade' }, svg)
  const gPed = el('g', { class: 'fade' }, svg)
  const gDel = el('g', { class: 'fade' }, svg)
  label(gSpeed, 40, 22, tr('VELOCIDADE', 'SPEED'))
  label(gPed, 40, 158, tr('ACELERADOR E FREIO (A)', 'THROTTLE AND BRAKE (A)'))
  label(gDel, 40, 210, tr('DIFERENÇA ACUMULADA (B − A)', 'CUMULATIVE DELTA (B − A)'))
  el('line', { x1: 40, x2: 460, y1: YD(0), y2: YD(0), stroke: '#3a3a44', 'stroke-dasharray': '3 3' }, gDel)
  const pa = el('path', { fill: 'none', stroke: C.B, 'stroke-width': 2 }, gSpeed)
  const pb = el('path', { fill: 'none', stroke: C.A, 'stroke-width': 2 }, gSpeed)
  const pd = el('path', { fill: 'none', stroke: C.A, 'stroke-width': 2 }, gDel)
  const thr = el('path', { fill: 'rgba(52,211,153,.55)' }, gPed)
  const brk = el('path', { fill: 'rgba(225,6,0,.75)' }, gPed)
  corners.forEach(([c], i) => txt(gSpeed, X(c * (N - 1)), 144, `${tr('C', 'T')}${i + 1}`, { 'text-anchor': 'middle', 'font-size': 9, fill: C.muted }))
  const cursor = el('line', { y1: 30, y2: 290, stroke: '#fff', 'stroke-width': 1, opacity: 0.5 }, svg)
  const end = txt(svg, 460, 290, '', { 'text-anchor': 'end', 'font-size': 12, 'font-weight': 900, fill: C.A })
  const leg = el('g', { transform: 'translate(330,14)' }, svg)
  el('rect', { width: 10, height: 10, rx: 2, fill: C.B }, leg)
  txt(leg, 14, 9, 'A', { 'font-size': 10, 'font-weight': 700, fill: C.text })
  el('rect', { x: 34, width: 10, height: 10, rx: 2, fill: C.A }, leg)
  txt(leg, 48, 9, 'B', { 'font-size': 10, 'font-weight': 700, fill: C.text })
  return (t) => {
    const upto = Math.max(1, Math.round(clamp(t / 13) * (N - 1)))
    const line = (arr: number[], Y: (v: number) => number) =>
      arr.slice(0, upto + 1).map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('')
    pa.setAttribute('d', line(A, YS))
    pb.setAttribute('d', line(B, YS))
    pd.setAttribute('d', line(delta, YD))
    let dT = 'M40,190'
    let dB = ''
    for (let i = 0; i <= upto; i++) {
      const slope = i ? A[i] - A[i - 1] : 0
      const th = slope < -0.4 ? 0 : clamp((A[i] - 80) / 240)
      dT += `L${X(i).toFixed(1)},${(190 - th * 26).toFixed(1)}`
      if (slope < -0.4) dB += `M${X(i).toFixed(1)},188h2.2v6h-2.2z`
    }
    thr.setAttribute('d', `${dT}L${X(upto).toFixed(1)},190Z`)
    brk.setAttribute('d', dB)
    cursor.setAttribute('x1', String(X(upto)))
    cursor.setAttribute('x2', String(X(upto)))
    fade(gSpeed, t < 4 || t >= 12 ? 1 : 0.3)
    fade(gPed, t >= 4 && t < 8 ? 1 : t >= 12 ? 0.6 : 0.25)
    fade(gDel, t >= 8 ? 1 : 0.25)
    end.textContent = t >= 12 ? `B ${final >= 0 ? '+' : ''}${num(final, 3)} s` : ''
  }
}

// ---------------- números curiosos ----------------
const numbers: Scene = (svg) => {
  const tile = (x: number, y: number, name: string) => {
    const g = el('g', { transform: `translate(${x},${y})`, class: 'fade' }, svg)
    el('rect', { width: 222, height: 132, rx: 12, fill: '#141418', stroke: C.line }, g)
    label(g, 14, 22, name)
    return g
  }
  const big = (g: Element) => txt(g, 206, 92, '', { 'text-anchor': 'end', 'font-size': 24, 'font-weight': 900, 'font-style': 'italic', fill: C.text })
  const g1 = tile(12, 12, tr('FORÇA NA FREADA', 'BRAKING FORCE'))
  const g2 = tile(246, 12, tr('TEMPERATURA DO FREIO', 'BRAKE TEMPERATURE'))
  const g3 = tile(12, 156, tr('BATIMENTOS', 'HEART RATE'))
  const g4 = tile(246, 156, tr('PESO PERDIDO EM SUOR', 'WEIGHT LOST IN SWEAT'))
  el('path', { d: 'M40,110 A60,60 0 0 1 160,110', fill: 'none', stroke: '#2a2a33', 'stroke-width': 10 }, g1)
  const arc = el('path', { fill: 'none', stroke: C.accent, 'stroke-width': 10 }, g1)
  const needle = el('line', { x1: 100, y1: 110, x2: 100, y2: 58, stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round' }, g1)
  const gv = txt(g1, 196, 112, '', { 'text-anchor': 'end', 'font-size': 22, 'font-weight': 900, 'font-style': 'italic', fill: C.text })
  const disc = el('circle', { cx: 60, cy: 80, r: 34, fill: '#2a2a33', stroke: '#111', 'stroke-width': 6 }, g2)
  el('circle', { cx: 60, cy: 80, r: 12, fill: '#141418' }, g2)
  const tv = big(g2)
  const heart = el('path', { d: 'M60,104 C20,78 28,46 50,46 C58,46 60,52 60,52 C60,52 62,46 70,46 C92,46 100,78 60,104 Z', fill: C.accent }, g3)
  const hv = big(g3)
  const drop = el('path', { d: 'M60,44 C60,44 36,74 36,88 A24,24 0 0 0 84,88 C84,74 60,44 60,44 Z', fill: '#60a5fa' }, g4)
  const wv = big(g4)
  const tiles = [g1, g2, g3, g4]
  return (t) => {
    const k1 = ease(t / 2.2)
    const k2 = ease((t - 3.5) / 2.5)
    const k3 = clamp((t - 7) / 2.5)
    const k4 = ease((t - 10.5) / 2.5)
    const ang = Math.PI * (1 - (5 * k1) / 6)
    needle.setAttribute('x2', String(100 + 52 * Math.cos(ang)))
    needle.setAttribute('y2', String(110 - 52 * Math.sin(ang)))
    const ex = 100 + 60 * Math.cos(ang)
    const ey = 110 - 60 * Math.sin(ang)
    arc.setAttribute('d', k1 > 0.01 ? `M40,110 A60,60 0 0 1 ${ex.toFixed(1)},${ey.toFixed(1)}` : '')
    gv.textContent = `${num(5 * k1, 1)} G`
    disc.setAttribute('fill', `rgb(${Math.round(42 + 210 * k2)},${Math.round(42 + 60 * k2)},${Math.round(51 - 30 * k2)})`)
    disc.style.filter = k2 > 0.5 ? `drop-shadow(0 0 ${Math.round(14 * k2)}px rgba(255,120,40,.8))` : ''
    tv.textContent = `${Math.round(200 + 850 * k2).toLocaleString(locale())} °C`
    const bpm = Math.round(70 + 100 * k3)
    const beat = 1 + (k3 > 0 ? 0.12 * Math.max(0, Math.sin(t * (bpm / 60) * Math.PI * 2)) : 0)
    heart.setAttribute('transform', `translate(60,75) scale(${beat.toFixed(3)}) translate(-60,-75)`)
    hv.textContent = `${bpm} bpm`
    drop.setAttribute('transform', `translate(60,${(72 + 8 * Math.sin(t * 3)).toFixed(1)}) scale(${(1 - 0.3 * k4).toFixed(2)}) translate(-60,-72)`)
    wv.textContent = `−${num(3 * k4, 1)} kg`
    const active = t < 3.5 ? 0 : t < 7 ? 1 : t < 10.5 ? 2 : 3
    tiles.forEach((g, i) => fade(g, i === active ? 1 : i < active ? 0.75 : 0.35))
  }
}

export const SCENES: Record<string, Scene> = {
  'fim-de-semana': weekend,
  pneus: tyres,
  'pit-stop': pitStop,
  'carro-2026': car2026,
  bandeiras: flags,
  ultrapassagem: overtake,
  telemetria: telemetry,
  numeros: numbers,
}

/** Só para testes: a simulação do pit stop (sem SVG). */
export const _simulateCar = simulateCar
