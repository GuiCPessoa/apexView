// Conteúdo do Guia: cada tema tem um resumo, etapas ligadas à animação e um exemplo real do apexView.
// As animações ficam em scenes.ts (mesmo id). Textos revisados para 2026; confira as regras novas antes de mudar.
import type { ReactNode } from 'react'
import { getLang } from '../lib/i18n'
import type { Route } from '../lib/route'
import { CATEGORY_EN, TOPICS_EN } from './topics.en'

export type TopicCategory = 'Começando' | 'O carro' | 'A corrida' | 'Lendo o apexView'
export const CATEGORIES: TopicCategory[] = ['Começando', 'O carro', 'A corrida', 'Lendo o apexView']

export interface TopicStep {
  /** segundo da animação em que a etapa começa */
  t: number
  title: string
  text: string
}

export interface Topic {
  id: string // slug da rota: #/guia/{id}
  n: string
  category: TopicCategory
  title: string
  /** frase do cartão no início do Guia */
  teaser: string
  stat: { value: string; label: string }
  /** tema em uma frase, no topo da explicação */
  summary: string
  /** duração da animação, em segundos */
  duration: number
  /** a animação reproduz uma situação inventada (e não uma ilustração de conceito) */
  simulation?: boolean
  steps: TopicStep[]
  more: ReactNode
  practice: { text: string; label: string; route: Extract<Route, { view: 'session' }>; destination: string }
}

const LV_RACE = '2026/21-las-vegas/R'
const LV_QUALI = '2026/21-las-vegas/Q'

export const TOPICS: Topic[] = [
  {
    id: 'fim-de-semana',
    n: '02',
    category: 'Começando',
    title: 'O fim de semana',
    teaser: 'Treinos, classificação em três partes e corrida: o que acontece em cada dia e o que vale ponto.',
    stat: { value: '25 · 18 · 15', label: 'pontos para os 3 primeiros' },
    summary: 'Na sexta e no sábado as equipes treinam e definem a ordem de largada. No domingo é a corrida, que dá os pontos.',
    duration: 16,
    steps: [
      { t: 0, title: 'Sexta: dois treinos livres', text: 'Uma hora cada. As equipes testam ajustes e pneus. O resultado não vale nada: serve para aprender.' },
      { t: 3, title: 'Sábado: último treino e a classificação', text: 'A classificação define a ordem de largada. Ela tem três partes, e a cada parte os mais lentos saem.' },
      { t: 6, title: 'Q1: os 6 mais lentos ficam de fora', text: 'São 22 carros. Em 18 minutos, cada um tenta a volta mais rápida. Os 6 piores largam do 17º ao 22º.' },
      { t: 9.5, title: 'Q2: mais 6 saem', text: 'Os 16 que sobraram têm 15 minutos. Os 6 mais lentos largam do 11º ao 16º.' },
      { t: 13, title: 'Q3: a disputa pela pole', text: 'Os 10 melhores têm 12 minutos. A volta mais rápida larga em 1º: é a pole position.' },
    ],
    more: (
      <>
        No domingo, a corrida dá pontos aos 10 primeiros: <b>25, 18, 15, 12, 10, 8, 6, 4, 2 e 1</b>. Em alguns fins de semana
        existe também a <b>sprint</b>: uma corrida curta no sábado, com classificação própria e pontos para os 8 primeiros.
      </>
    ),
    practice: {
      text: 'Na classificação de Las Vegas 2026, Antonelli fez a pole com 1:33.893, 0,258 s à frente de Verstappen. O gráfico usa a ordem real daquela classificação.',
      label: 'Ver a classificação de Las Vegas',
      route: { view: 'session', path: LV_QUALI },
      destination: 'Sessões › Las Vegas 2026 › Classificação',
    },
  },
  {
    id: 'pneus',
    n: '03',
    category: 'A corrida',
    title: 'Pneus',
    teaser: 'Por que o macio é rápido e gasta logo, e o duro é lento mas dura.',
    stat: { value: '19 voltas', label: 'de macio de Verstappen em Las Vegas' },
    summary: 'Pneu macio é rápido, mas gasta logo. O duro é mais lento, mas dura muito. Escolher quando trocar é metade da estratégia.',
    duration: 14,
    steps: [
      { t: 0, title: 'Três tipos para pista seca', text: 'Em cada GP chegam três compostos: macio (faixa vermelha), médio (amarela) e duro (branca).' },
      { t: 3, title: 'Macio: o mais rápido no começo', text: 'Ele gruda mais no asfalto, então as primeiras voltas com ele são as mais rápidas.' },
      { t: 6.5, title: '… mas gasta rápido', text: 'A cada volta ele perde aderência e o tempo de volta sobe. Em poucas voltas, já fica mais lento que o duro.' },
      { t: 10, title: 'Duro: lento, mas constante', text: 'Começa mais lento e quase não muda. Aguenta muitas voltas sem perder ritmo.' },
    ],
    more: (
      <>
        Em corrida sem chuva, cada piloto precisa usar <b>pelo menos dois compostos diferentes</b>, por isso todo mundo para pelo
        menos uma vez. Na chuva entram o <b>intermediário</b> (verde, para pouca água) e o <b>de chuva</b> (azul, para muita
        água). O gráfico é uma ilustração: o desgaste real muda com a pista e o calor.
      </>
    ),
    practice: {
      text: 'Em Las Vegas, Verstappen e Norris largaram de macio e trocaram para médio na volta 19. Correram as 31 voltas finais com o mesmo jogo de pneus.',
      label: 'Ver a estratégia de Las Vegas',
      route: { view: 'session', path: LV_RACE, tab: 'strategy', focus: ['VER', 'NOR'] },
      destination: 'Sessões › Las Vegas 2026 › Corrida › Estratégia de pneus',
    },
  },
  {
    id: 'pit-stop',
    n: '04',
    category: 'A corrida',
    title: 'Pit stop e estratégia',
    teaser: 'Como parar antes do rival pode render uma posição sem ultrapassar na pista.',
    stat: { value: '16 paradas', label: 'na mesma volta em Las Vegas, durante o safety car' },
    summary: 'Parar nos boxes custa uns 20 segundos. Mas parar na hora certa pode fazer um piloto ganhar a posição sem ultrapassar ninguém na pista.',
    duration: 18,
    simulation: true,
    steps: [
      { t: 0, title: 'B está logo à frente de A', text: 'Os dois estão com pneus gastos e no mesmo ritmo. Na pista, A não consegue passar.' },
      { t: 3.4, title: 'A para primeiro', text: 'Entra no box, troca os quatro pneus em uns 2 segundos e volta. No caminho, perde tempo e cai bem atrás de B.' },
      { t: 6.5, title: 'Com pneu novo, A é mais rápido', text: 'A cada volta, A tira um pedaço da diferença. B continua com o pneu gasto.' },
      { t: 11.3, title: 'B para depois', text: 'Agora é B que perde o tempo do box.' },
      { t: 14.5, title: 'A volta na frente: undercut', text: 'A ganhou a posição sem ultrapassar na pista. A estratégia contrária, parar depois para aproveitar a pista livre, se chama overcut.' },
    ],
    more: (
      <>
        O tempo perdido no box é o percurso mais lento pelo pit lane (limite de 80 km/h) mais o tempo parado. Com o{' '}
        <b>safety car</b> na pista, todo mundo anda devagar e parar custa bem menos: por isso tantos pilotos param nessa hora.
        Na animação, o tempo está acelerado.
      </>
    ),
    practice: {
      text: 'Em Las Vegas, na volta 18, Hamilton era 7º e Norris 8º. Norris parou na volta 19 e Hamilton na 20. Duas voltas depois, Norris estava em 6º e Hamilton em 14º.',
      label: 'Ver os pit stops de Las Vegas',
      route: { view: 'session', path: LV_RACE, tab: 'pits', focus: ['NOR', 'HAM'] },
      destination: 'Sessões › Las Vegas 2026 › Corrida › Pit stops',
    },
  },
  {
    id: 'carro-2026',
    n: '05',
    category: 'O carro',
    title: 'O carro de 2026',
    teaser: 'Motor quase metade elétrico e asas que mudam entre reta e curva.',
    stat: { value: '350 kW', label: 'do motor elétrico, quase o triplo de antes' },
    summary: 'Em 2026, quase metade da força vem do motor elétrico, e as asas mudam de posição entre a reta e a curva.',
    duration: 14,
    steps: [
      { t: 0, title: 'Na reta, as asas abrem', text: 'As abas das asas da frente e de trás se abrem. O carro corta o ar com menos resistência e ganha velocidade.' },
      { t: 3.5, title: 'O motor elétrico empurra junto', text: 'O motor a combustão e o elétrico trabalham juntos. O elétrico chega a 350 kW, quase o triplo do que era antes.' },
      { t: 7, title: 'Na freada, a bateria recarrega', text: 'Quando o piloto freia, o motor elétrico vira gerador: a energia da freada volta para a bateria.' },
      { t: 10, title: 'Na curva, as asas fecham', text: 'Fechadas, as asas empurram o carro contra o chão. Com mais aderência, ele faz a curva mais rápido.' },
    ],
    more: (
      <>
        O combustível é 100% sustentável. A peça que recuperava energia do turbo (MGU-H) foi retirada, e a energia agora vem
        só das freadas. Por isso, administrar a bateria ao longo da volta virou parte central da corrida.
      </>
    ),
    practice: {
      text: 'Na telemetria do apexView dá para ver onde cada piloto acelera e onde freia. É nessas freadas que a bateria recarrega.',
      label: 'Ver a telemetria do treino 2 do Catar',
      route: { view: 'session', path: '2026/22-lusail/FP2', tab: 'telemetry' },
      destination: 'Sessões › Catar 2026 › Treino 2 › Telemetria',
    },
  },
  {
    id: 'bandeiras',
    n: '06',
    category: 'A corrida',
    title: 'Bandeiras e safety car',
    teaser: 'O que cada bandeira manda fazer e por que o safety car embola a corrida.',
    stat: { value: 'Voltas 17 a 25', label: 'com safety car em Las Vegas' },
    summary: 'As bandeiras avisam os pilotos do que acontece na pista. O safety car é o carro que segura o pelotão quando há perigo.',
    duration: 16,
    steps: [
      { t: 0, title: 'Verde: pista livre', text: 'Corrida normal, cada um no seu ritmo, com distância entre os carros.' },
      { t: 3, title: 'Amarela: perigo naquele trecho', text: 'Algo aconteceu ali, como um carro parado. É proibido ultrapassar e é preciso diminuir.' },
      { t: 6, title: 'Entra o safety car', text: 'Para tirar o carro com segurança, o safety car entra na frente do líder. Ninguém pode ultrapassar.' },
      { t: 9, title: 'O pelotão se junta', text: 'Todos andam devagar atrás dele, e as distâncias somem: quem estava 20 segundos atrás cola no carro da frente.' },
      { t: 12.5, title: 'Relargada', text: 'O safety car sai da pista, a bandeira verde volta e a corrida recomeça com todos juntos.' },
    ],
    more: (
      <>
        <span className="gd-flag"><i style={{ background: '#34d399' }} /><b>Verde</b> pista livre</span>
        <span className="gd-flag"><i style={{ background: '#f5c84c' }} /><b>Amarela</b> perigo, não ultrapasse</span>
        <span className="gd-flag"><i style={{ background: '#3b82f6' }} /><b>Azul</b> deixe passar quem vai te dar uma volta</span>
        <span className="gd-flag"><i style={{ background: '#e10600' }} /><b>Vermelha</b> corrida interrompida, todos ao box</span>
        <span className="gd-flag"><i className="chequered" /><b>Quadriculada</b> fim</span>
        <span className="gd-flag"><i className="black-white" /><b>Preta e branca</b> advertência</span>
        Existe também o <b>safety car virtual</b> (VSC): nenhum carro entra, mas todos reduzem para uma velocidade fixa e as
        distâncias se mantêm.
      </>
    ),
    practice: {
      text: 'Em Las Vegas, o safety car ficou na pista da volta 17 à 25. Na volta 19, 16 pilotos aproveitaram para parar: com o pelotão devagar, a parada custou menos.',
      label: 'Ver o safety car no gráfico de posições',
      route: { view: 'session', path: LV_RACE, tab: 'race' },
      destination: 'Sessões › Las Vegas 2026 › Corrida › Posições volta a volta',
    },
  },
  {
    id: 'ultrapassagem',
    n: '07',
    category: 'A corrida',
    title: 'Ultrapassagem',
    teaser: 'Ar sujo, vácuo e a energia extra para quem está a menos de 1 segundo.',
    stat: { value: '+14 posições', label: 'de Piastri em Las Vegas, do 17º ao 3º' },
    summary: 'Seguir de perto é difícil por causa do ar sujo. Na reta, o vácuo e a energia extra ajudam quem vem atrás a passar.',
    duration: 14,
    steps: [
      { t: 0, title: 'Na curva, o ar fica sujo', text: 'O carro da frente deixa um ar turbulento. Quem vem atrás perde aderência, escorrega e fica um pouco para trás.' },
      { t: 3.5, title: 'Na reta, o vácuo ajuda', text: 'Logo atrás de outro carro, há menos ar empurrando contra. Quem vem atrás ganha velocidade.' },
      { t: 7, title: 'A menos de 1 s: energia extra', text: 'Se estiver a menos de 1 segundo no ponto de medição, o piloto de trás ganha energia elétrica extra: o modo de ultrapassagem.' },
      { t: 10, title: 'Lado a lado antes da freada', text: 'Mais rápido, ele sai do vácuo, emparelha e completa a ultrapassagem na freada da curva seguinte.' },
    ],
    more: (
      <>
        Até 2025, essa ajuda era o <b>DRS</b>, que abria a asa traseira de quem estava a menos de 1 segundo. Em 2026 todos abrem
        as asas nas retas, e a vantagem de quem ataca passou a ser a energia extra.
      </>
    ),
    practice: {
      text: 'Em Las Vegas, Piastri largou em 17º e terminou em 3º: ganhou 14 posições, a maior recuperação da corrida.',
      label: 'Ver o duelo de Piastri em Las Vegas',
      route: { view: 'session', path: LV_RACE, tab: 'duel', focus: ['PIA', 'NOR'] },
      destination: 'Sessões › Las Vegas 2026 › Corrida › Duelo (PIA × NOR)',
    },
  },
  {
    id: 'telemetria',
    n: '08',
    category: 'Lendo o apexView',
    title: 'Lendo a telemetria',
    teaser: 'Velocidade, acelerador, freio e a diferença entre dois pilotos, ponto a ponto.',
    stat: { value: '0,258 s', label: 'entre Antonelli e Verstappen na classificação' },
    summary: 'A telemetria mostra, metro a metro, o que cada piloto fez na volta. Comparando dois pilotos, dá para ver onde um ganha do outro.',
    duration: 16,
    steps: [
      { t: 0, title: 'Velocidade: cada vale é uma curva', text: 'O gráfico vai do início ao fim da volta. Onde a linha cai, o piloto freou para fazer uma curva.' },
      { t: 4, title: 'Acelerador e freio', text: 'Embaixo, a faixa verde mostra quanto o piloto acelera e a vermelha, quando ele freia.' },
      { t: 8, title: 'A diferença acumulada', text: 'A última linha soma, ponto a ponto, quanto B está atrás (acima de zero) ou à frente de A.' },
      { t: 12, title: 'No fim, a diferença da volta', text: 'O último ponto dessa linha é a diferença entre os dois tempos de volta.' },
    ],
    more: (
      <>
        Na tela Sessões há outros gráficos: os <b>mini setores</b> dividem a pista em pedaços e pintam cada um com a cor de quem
        foi mais rápido ali, e a <b>diferença para o líder</b> mostra, volta a volta, quantos segundos cada piloto está atrás do
        1º. A curva é uma ilustração.
      </>
    ),
    practice: {
      text: 'Antonelli e Verstappen na classificação de Las Vegas: as voltas dos dois ficaram separadas por 0,258 s. A telemetria mostra em que curvas essa diferença apareceu.',
      label: 'Comparar Antonelli e Verstappen',
      route: { view: 'session', path: LV_QUALI, tab: 'telemetry', focus: ['ANT', 'VER'] },
      destination: 'Sessões › Las Vegas 2026 › Classificação › Telemetria (ANT × VER)',
    },
  },
  {
    id: 'numeros',
    n: '09',
    category: 'Começando',
    title: 'Números curiosos',
    teaser: 'Força G, freios em brasa e o que o corpo do piloto aguenta.',
    stat: { value: 'até ~5 G', label: 'nas freadas mais fortes' },
    summary: 'Um carro de F1 leva o corpo do piloto e as peças a extremos que nenhum carro de rua chega perto.',
    duration: 14,
    steps: [
      { t: 0, title: 'Até ~5 G na freada', text: 'Numa freada forte, o corpo do piloto é jogado para a frente com cerca de 5 vezes o próprio peso.' },
      { t: 3.5, title: 'Freios a mais de 1.000 °C', text: 'Os discos de carbono ficam vermelhos de tão quentes. Eles só funcionam bem quando estão quentes.' },
      { t: 7, title: 'Coração a ~170 batimentos', text: 'Durante a corrida, o coração do piloto fica entre 150 e 180 batimentos por minuto, por quase duas horas.' },
      { t: 10.5, title: 'Até ~3 kg de suor', text: 'Em corridas quentes, como no Catar, o piloto pode perder 2 a 3 kg só em suor.' },
    ],
    more: <>Os números variam por pista e por piloto: são ordens de grandeza, não medições de uma corrida específica.</>,
    practice: {
      text: 'Na classificação de Las Vegas, a maior velocidade registrada foi de Piastri: 323 km/h no ponto de medição.',
      label: 'Ver os destaques da classificação',
      route: { view: 'session', path: LV_QUALI, tab: 'highlights' },
      destination: 'Sessões › Las Vegas 2026 › Classificação › Destaques',
    },
  },
]

/** Nome da categoria no idioma do site (o valor guardado fica em português). */
export const categoryLabel = (c: TopicCategory): string => (getLang() === 'en' ? (CATEGORY_EN[c] ?? c) : c)

let english: Topic[] | null = null

/** Temas no idioma do site: em inglês, os textos de topics.en.tsx sobre a mesma estrutura. */
export function topics(): Topic[] {
  if (getLang() !== 'en') return TOPICS
  english ??= TOPICS.map((topic) => {
    const en = TOPICS_EN[topic.id]
    if (!en) return topic
    return {
      ...topic,
      title: en.title,
      teaser: en.teaser,
      stat: en.stat,
      summary: en.summary,
      steps: topic.steps.map((s, i) => ({ ...s, ...(en.steps[i] ?? {}) })),
      more: en.more,
      practice: { ...topic.practice, ...en.practice },
    }
  })
  return english
}

export const topicById = (id: string | null | undefined): Topic | undefined => topics().find((t) => t.id === id)

/** Etapa em andamento no instante `t` da animação. */
export function stepAt(topic: Topic, t: number): number {
  let k = 0
  topic.steps.forEach((s, i) => {
    if (t >= s.t) k = i
  })
  return k
}
