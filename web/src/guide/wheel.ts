// Volante do Guia: foto real (Alpine, temporada 2021, domínio público) e os comandos marcados nela.
// Posições em % da foto recortada (900 × 616): x, y = centro; w = largura do anel; h = altura, se retangular.
// Só entram comandos com o nome escrito no volante: os sem rótulo ficam de fora para não explicarmos no chute.
// Os textos em inglês ficam em wheel.en.ts; cada campo de texto devolve o idioma atual do site.
import { getLang, t } from '../lib/i18n'
import { WHEEL_EN, type WheelText } from './wheel.en'

export type WheelGroup = 'drive' | 'setup' | 'team'

export const WHEEL_GROUPS: { id: WheelGroup; label: string }[] = [
  {
    id: 'drive',
    get label() {
      return t('Pilotagem', 'Driving')
    },
  },
  {
    id: 'setup',
    get label() {
      return t('Ajustes do carro', 'Car settings')
    },
  },
  {
    id: 'team',
    get label() {
      return t('Box e equipe', 'Pits and team')
    },
  },
]

export interface WheelControl {
  id: string
  group: WheelGroup
  name: string
  short: string
  when: string
  x: number
  y: number
  w: number
  h?: number
  /** posição do número, se não for a padrão (acima e à direita do comando) */
  mark?: [number, number]
  /** zoom ao escolher (padrão: 1,7 no computador e 2,1 no celular) */
  zoom?: number
  /** etiqueta de regra, por ser um volante de 2021 */
  rule?: string
  what: string
  does: string
  example: string
}

export const PHOTO_ASPECT = 900 / 616
export const photoCredit = () =>
  t(
    'Foto: Declan M. Martin, GP dos EUA de 2021 · domínio público, via Wikimedia Commons',
    'Photo: Declan M. Martin, 2021 United States GP · public domain, via Wikimedia Commons',
  )

export const WHEEL_CONTROLS: WheelControl[] = [
  // pilotagem
  {
    id: 'visor', group: 'drive', name: 'Visor', short: 'tela central', when: 'O tempo todo', x: 50.9, y: 23.5, w: 33.5, h: 29, mark: [66.4, 37.5], zoom: 1.35,
    what: 'A tela no meio do volante. É o painel do carro.',
    does: 'Mostra a marcha, a velocidade e o delta: a diferença para a melhor volta do piloto, em verde se ele está mais rápido e em vermelho se está mais lento. Também mostra a carga da bateria e mensagens da equipe.',
    example: 'Numa volta de classificação, o piloto olha o delta na saída de cada curva para saber se a volta está boa.',
  },
  {
    id: 'luzes', group: 'drive', name: 'Luzes de troca', short: 'LEDs no topo', when: 'Em toda aceleração', x: 51, y: 6.4, w: 33, h: 5.5, mark: [68.6, 5.4], zoom: 1.5,
    what: 'A fileira de luzes acima do visor e as colunas de luzes dos dois lados.',
    does: 'As luzes de cima acendem uma a uma conforme o motor gira mais rápido. Quando a fileira inteira acende, é a hora exata de subir a marcha. As luzes dos lados funcionam como alerta, por exemplo de bandeira amarela.',
    example: 'Na largada, o piloto troca de marcha olhando as luzes, sem precisar ler número nenhum.',
  },
  {
    id: 'borboletas', group: 'drive', name: 'Borboletas e embreagem', short: 'atrás do volante', when: 'O tempo todo', x: 22.4, y: 67.5, w: 6.5,
    what: 'Alavancas que ficam atrás do volante, ao alcance dos dedos. Pelo vão à esquerda dá para ver a ponta de uma delas.',
    does: 'As de cima trocam a marcha: puxar a da direita sobe uma marcha e a da esquerda reduz. As de baixo são a embreagem. O carro não tem pedal de embreagem: ela só é usada para sair parado.',
    example: 'Na largada, o piloto segura a embreagem, acelera e vai soltando a alavanca para o carro sair sem patinar.',
  },
  {
    id: 'ov', group: 'drive', name: 'Overtake', short: 'OV', when: 'Atacando ou defendendo', x: 25.1, y: 23.5, w: 5.6, rule: 'Volante de 2021',
    what: 'O botão roxo OV, de overtake (ultrapassagem).',
    does: 'Libera, por alguns segundos, a energia extra guardada na bateria. O carro ganha força na reta. Depois, a bateria precisa ser recarregada.',
    example: 'Em 2026, essa ideia virou o modo de ultrapassagem: a energia extra só é liberada para quem está a menos de 1 segundo do carro da frente.',
  },
  {
    id: 'n', group: 'drive', name: 'Neutro', short: 'N', when: 'Raramente', x: 27.9, y: 34.4, w: 5.6,
    what: 'O botão verde N.',
    does: 'Coloca o câmbio em ponto morto, sem marcha engatada, para as rodas girarem livres.',
    example: 'Quando o carro para na pista com problema, o piloto aperta N para os fiscais conseguirem empurrar.',
  },
  // ajustes
  {
    id: 'bbal', group: 'setup', name: 'Balanço de freio', short: 'BRAKE BAL', when: 'Várias vezes por volta', x: 89.2, y: 23, w: 10,
    what: 'A rodinha BRAKE BAL, no canto direito, onde o polegar alcança sem soltar o volante.',
    does: 'Divide a força da freada entre as rodas da frente e as de trás. Mais na frente: o carro fica estável, mas custa a virar. Mais atrás: o carro vira melhor, mas a traseira pode escapar.',
    example: 'Antes de uma curva lenta, o piloto passa um pouco do freio para trás e, na reta seguinte, volta para a frente.',
  },
  {
    id: 'entry', group: 'setup', name: 'Diferencial na entrada', short: 'ENTRY', when: 'Conforme a curva e o pneu', x: 11.2, y: 22, w: 10,
    what: 'A rodinha ENTRY, no canto esquerdo, embaixo do polegar.',
    does: 'Numa curva, a roda de fora percorre um caminho maior que a de dentro e precisa girar mais rápido. O diferencial controla quanta liberdade cada roda tem. Esta rodinha ajusta isso na entrada da curva.',
    example: 'Mais solto, o carro aponta para dentro com facilidade. Mais travado, a traseira fica firme na freada.',
  },
  {
    id: 'multi', group: 'setup', name: 'Seletor multifunção', short: 'centro colorido', when: 'Quando a equipe pede um ajuste', x: 50.2, y: 58.8, w: 16,
    what: 'O seletor colorido do centro, com nomes como TYRE (pneus), BBAL (freio), DAMP e SHIFT (câmbio).',
    does: 'Funciona como um menu: o piloto gira até o sistema que quer mudar e ajusta o valor com os botões +1 e +10/−1. O resultado aparece no visor.',
    example: 'O engenheiro pede pelo rádio "SHIFT 3". O piloto gira o seletor até SHIFT e aperta +1 até chegar ao 3.',
  },
  {
    id: 'ajuste', group: 'setup', name: 'Botões de ajuste', short: '+10/−1 e +1', when: 'Junto com o seletor do centro', x: 29.1, y: 45.6, w: 5.8,
    what: 'O botão +10/−1, à esquerda, e o +1, do lado direito.',
    does: 'Mudam o valor do sistema escolhido no seletor do centro: +1 e −1 em passos pequenos, +10 para pular rápido.',
    example: 'Para ir do mapa 2 ao 5, o piloto aperta +1 três vezes.',
  },
  {
    id: 'soc', group: 'setup', name: 'Carga da bateria', short: 'SOC', when: 'Ao longo da corrida', x: 38.3, y: 51, w: 10,
    what: 'O seletor SOC, de state of charge: a carga da bateria.',
    does: 'Diz ao carro quanto de carga ele deve tentar manter na bateria. Mais alto: o carro guarda energia para usar depois. Mais baixo: gasta agora.',
    example: 'Antes de atacar um rival, o piloto guarda carga por algumas voltas para ter energia na hora da ultrapassagem.',
  },
  {
    id: 'rch', group: 'setup', name: 'Recarga', short: 'RCH', when: 'Quando a bateria está baixa', x: 29.4, y: 56.7, w: 5.8,
    what: 'O botão laranja RCH, de recharge (recarga).',
    does: 'Liga um modo em que o carro recupera mais energia nas freadas e nas desacelerações. A bateria enche mais rápido, mas o carro fica um pouco mais lento.',
    example: 'Depois de gastar a bateria defendendo a posição, o piloto recarrega por uma ou duas voltas.',
  },
  {
    id: 'pu', group: 'setup', name: 'Modos do motor', short: 'PU', when: 'Ao longo da corrida', x: 63, y: 51, w: 10,
    what: 'O seletor PU, de power unit: o conjunto do motor a combustão com o elétrico.',
    does: 'Escolhe o modo do motor, do mais forte ao mais econômico. Os modos fortes gastam mais combustível e cansam o motor.',
    example: 'Na classificação, modo máximo. Na corrida, um modo mais econômico para chegar ao fim com combustível.',
  },
  {
    id: 'torque', group: 'setup', name: 'Mapa de torque', short: 'TORQUE', when: 'Conforme a pista e o pneu', x: 61.9, y: 69.8, w: 9.5,
    what: 'O seletor TORQUE.',
    does: 'Muda como a força do motor chega às rodas quando o piloto pisa no acelerador: de forma suave ou agressiva.',
    example: 'Na chuva ou com pneus gastos, o piloto escolhe um mapa mais suave para as rodas não patinarem na saída das curvas.',
  },
  {
    id: 'scenario', group: 'setup', name: 'Cenários', short: 'SCENARIO', when: 'Em momentos especiais', x: 39.1, y: 69.8, w: 9.5,
    what: 'O seletor SCENARIO.',
    does: 'Guarda conjuntos prontos de ajustes, preparados pelos engenheiros. Um giro muda várias coisas de uma vez, em vez de mexer em uma por uma.',
    example: 'Atrás do safety car, um cenário pode mudar motor, energia e freio de uma vez só.',
  },
  // box e equipe
  {
    id: 'pit', group: 'team', name: 'Limitador do pit', short: 'PIT', when: 'Entrando e saindo do box', x: 78.7, y: 14.3, w: 6,
    what: 'O botão amarelo PIT.',
    does: 'Trava a velocidade do carro no limite do pit lane, em geral 80 km/h. Passar do limite, mesmo por pouco, dá punição.',
    example: 'O piloto aperta logo depois da linha de entrada do box e solta na linha de saída.',
  },
  {
    id: 'radio', group: 'team', name: 'Rádio', short: 'R', when: 'Para falar com a equipe', x: 76.2, y: 25.2, w: 5.6,
    what: 'O botão vermelho R.',
    does: 'Enquanto o botão está apertado, o microfone do capacete fica ligado e o piloto fala com o engenheiro. Para ouvir, não precisa apertar nada.',
    example: '"Os pneus traseiros acabaram": o piloto aperta R para avisar a equipe e pedir a parada.',
  },
  {
    id: 'ok', group: 'team', name: 'Confirmar', short: 'OK', when: 'Ao mudar um ajuste', x: 73.3, y: 35.6, w: 5.6,
    what: 'O botão branco OK.',
    does: 'Confirma uma escolha feita no visor ou responde a um pedido da equipe sem falar.',
    example: 'A equipe manda no visor "BOX NESTA VOLTA?" e o piloto confirma apertando OK.',
  },
]

// cada texto do comando segue o idioma do site (a ordem, as posições e os ids não mudam)
const TEXT_KEYS: (keyof WheelText)[] = ['name', 'short', 'when', 'rule', 'what', 'does', 'example']
for (const c of WHEEL_CONTROLS) {
  for (const key of TEXT_KEYS) {
    const pt = c[key]
    if (pt == null) continue
    Object.defineProperty(c, key, {
      enumerable: true,
      get: () => (getLang() === 'en' ? (WHEEL_EN[c.id]?.[key] ?? pt) : pt),
    })
  }
}

/** Posição do número de um comando (em % da foto). */
export function markPosition(c: WheelControl): [number, number] {
  return c.mark ?? [c.x + (c.w / 2) * 0.74, c.y - (c.w / 2) * 0.74 * PHOTO_ASPECT]
}

/**
 * Comando tocado: o mais perto do ponto (em px dentro da foto, que mede `width` × `height`).
 * Aceita até `maxPx` além da borda do comando, porque dedo e mouse são imprecisos.
 */
export function nearestControl(px: number, py: number, width: number, height: number, maxPx: number): string | null {
  let best: string | null = null
  let bestScore = Infinity
  for (const c of WHEEL_CONTROLS) {
    const cx = (c.x / 100) * width
    const cy = (c.y / 100) * height
    const radius = Math.max(maxPx, (c.w / 100) * width * 0.5)
    const d = Math.hypot(px - cx, py - cy)
    // compara pela distância até a borda: num comando grande, tocar longe do centro ainda vale
    const score = d - radius
    if (d <= radius && score < bestScore) {
      bestScore = score
      best = c.id
    }
  }
  return best
}

export interface Zoom {
  /** deslocamento e escala aplicados à foto */
  x: number
  y: number
  scale: number
  /** onde o comando ficou depois do zoom (px dentro do palco) e o tamanho dele */
  cx: number
  cy: number
  size: number
}

/** Zoom até o comando: aproxima e centraliza (no computador, um pouco à esquerda, para o balão caber). */
export function zoomTo(c: WheelControl, width: number, height: number, phone: boolean): Zoom {
  const scale = c.zoom ?? (phone ? 2.1 : 1.7)
  const px = (c.x / 100) * width
  const py = (c.y / 100) * height
  const tx = (phone ? 0.5 : 0.34) * width
  const ty = 0.5 * height
  const x = Math.min(0, Math.max(width - width * scale, tx - px * scale))
  const y = Math.min(0, Math.max(height - height * scale, ty - py * scale))
  return { x, y, scale, cx: px * scale + x, cy: py * scale + y, size: (c.w / 100) * width * scale }
}
