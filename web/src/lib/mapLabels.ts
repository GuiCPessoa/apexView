// Rótulos dos carros no mapa ao vivo (siglas dos 3 primeiros e dos pilotos em foco): cada um vai
// para um dos quatro cantos em volta do carro, o primeiro que não encosta em outro rótulo nem em
// outro carro com rótulo. Tudo puro, para testar; o desenho fica em components/CarsCanvas.tsx.

/** Canto do rótulo: 0 direita-acima (o padrão), 1 direita-abaixo, 2 esquerda-acima, 3 esquerda-abaixo. */
export type LabelCorner = 0 | 1 | 2 | 3

export interface LabelItem {
  id: string
  x: number // centro do carro (unidades do mapa)
  y: number
  r: number // raio do carro
  w: number // largura do texto
  h: number // altura do texto (tamanho da fonte)
  /** Sempre aparece (piloto em foco), mesmo sem canto livre. */
  keep: boolean
}

export interface Rect {
  x0: number
  y0: number
  x1: number
  y1: number
}

const CORNERS: LabelCorner[] = [0, 1, 2, 3]

/** Ponto onde o texto começa (esquerda, linha de base) para o canto dado. */
export function labelOrigin(it: Pick<LabelItem, 'x' | 'y' | 'r' | 'w' | 'h'>, corner: LabelCorner): [number, number] {
  const right = corner === 0 || corner === 1
  const up = corner === 0 || corner === 2
  const x = right ? it.x + it.r * 2 : it.x - it.r * 2 - it.w
  const y = up ? it.y - it.r * 1.4 : it.y + it.r * 1.4 + it.h * 0.75
  return [x, y]
}

/** Caixa ocupada pelo texto (com uma folga pequena). */
export function labelRect(it: Pick<LabelItem, 'x' | 'y' | 'r' | 'w' | 'h'>, corner: LabelCorner): Rect {
  const [x, y] = labelOrigin(it, corner)
  const pad = it.h * 0.12
  return { x0: x - pad, y0: y - it.h * 0.78 - pad, x1: x + it.w + pad, y1: y + it.h * 0.12 + pad }
}

const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
const coversDot = (a: Rect, d: { x: number; y: number; r: number }) =>
  d.x + d.r > a.x0 && d.x - d.r < a.x1 && d.y + d.r > a.y0 && d.y - d.r < a.y1

/**
 * Canto de cada rótulo, na ordem de prioridade de `items` (o mais importante primeiro); null =
 * não cabe (fica escondido). `prev` guarda a última escolha: o rótulo só troca de canto quando o
 * atual deixa de caber, para não ficar pulando enquanto os carros andam.
 */
export function placeLabels(items: LabelItem[], prev: ReadonlyMap<string, LabelCorner> = new Map()): Map<string, LabelCorner | null> {
  const out = new Map<string, LabelCorner | null>()
  const placed: Rect[] = []
  for (const it of items) {
    const last = prev.get(it.id)
    const order = last == null ? CORNERS : [last, ...CORNERS.filter((c) => c !== last)]
    const others = items.filter((o) => o !== it)
    const free = order.find((c) => {
      const rect = labelRect(it, c)
      return !placed.some((p) => overlaps(p, rect)) && !others.some((o) => coversDot(rect, o))
    })
    const corner = free ?? (it.keep ? (last ?? 0) : null)
    out.set(it.id, corner)
    if (corner != null) placed.push(labelRect(it, corner))
  }
  return out
}
