// Guia em inglês: os mesmos temas de topics.tsx, só com os textos traduzidos.
// Cada etapa segue a ordem (e o tempo da animação) da versão em português.
import type { ReactNode } from 'react'

export interface TopicText {
  title: string
  teaser: string
  stat: { value: string; label: string }
  summary: string
  steps: { title: string; text: string }[]
  more: ReactNode
  practice: { text: string; label: string; destination: string }
}

export const TOPICS_EN: Record<string, TopicText> = {
  'fim-de-semana': {
    title: 'The race weekend',
    teaser: 'Practice, three-part qualifying and the race: what happens each day and what scores points.',
    stat: { value: '25 · 18 · 15', label: 'points for the top 3' },
    summary: 'On Friday and Saturday the teams practise and set the starting order. Sunday is the race, which awards the points.',
    steps: [
      { title: 'Friday: two free practice sessions', text: 'One hour each. Teams test set-ups and tyres. The result counts for nothing: it is for learning.' },
      { title: 'Saturday: final practice and qualifying', text: 'Qualifying sets the starting order. It has three parts, and after each one the slowest drop out.' },
      { title: 'Q1: the 6 slowest are out', text: 'There are 22 cars. In 18 minutes, each one chases the fastest lap. The bottom 6 start from 17th to 22nd.' },
      { title: 'Q2: 6 more drop out', text: 'The remaining 16 get 15 minutes. The 6 slowest start from 11th to 16th.' },
      { title: 'Q3: the fight for pole', text: 'The top 10 get 12 minutes. The fastest lap starts 1st: that is pole position.' },
    ],
    more: (
      <>
        On Sunday, the race gives points to the top 10: <b>25, 18, 15, 12, 10, 8, 6, 4, 2 and 1</b>. Some weekends also have a{' '}
        <b>sprint</b>: a short race on Saturday, with its own qualifying and points for the top 8.
      </>
    ),
    practice: {
      text: 'In qualifying at Las Vegas 2026, Antonelli took pole with a 1:33.893, 0.258 s ahead of Verstappen. The chart uses the real order from that session.',
      label: 'See the Las Vegas qualifying',
      destination: 'Sessions › Las Vegas 2026 › Qualifying',
    },
  },
  pneus: {
    title: 'Tyres',
    teaser: 'Why the soft is fast but wears out quickly, and the hard is slow but lasts.',
    stat: { value: '19 laps', label: 'on softs for Verstappen in Las Vegas' },
    summary: 'The soft tyre is fast but wears out quickly. The hard is slower but lasts a long time. Choosing when to change is half the strategy.',
    steps: [
      { title: 'Three types for a dry track', text: 'Each GP gets three compounds: soft (red stripe), medium (yellow) and hard (white).' },
      { title: 'Soft: the fastest at first', text: 'It grips the tarmac harder, so the first laps on it are the quickest.' },
      { title: '… but it wears out fast', text: 'Every lap it loses grip and the lap time goes up. Within a few laps it is already slower than the hard.' },
      { title: 'Hard: slow but steady', text: 'It starts slower and barely changes. It lasts many laps without losing pace.' },
    ],
    more: (
      <>
        In a dry race, every driver has to use <b>at least two different compounds</b>, so everyone stops at least once. In the
        rain, the <b>intermediate</b> (green, for a little water) and the <b>wet</b> (blue, for lots of water) come in. The chart
        is an illustration: real wear changes with the track and the heat.
      </>
    ),
    practice: {
      text: 'In Las Vegas, Verstappen and Norris started on softs and switched to mediums on lap 19. They ran the final 31 laps on the same set of tyres.',
      label: 'See the Las Vegas strategy',
      destination: 'Sessions › Las Vegas 2026 › Race › Tyre strategy',
    },
  },
  'pit-stop': {
    title: 'Pit stops and strategy',
    teaser: 'How stopping before a rival can gain a place without overtaking on track.',
    stat: { value: '16 stops', label: 'on the same lap in Las Vegas, under the safety car' },
    summary: 'A pit stop costs around 20 seconds. But stopping at the right moment can let a driver gain a place without passing anyone on track.',
    steps: [
      { title: 'B is just ahead of A', text: 'Both are on worn tyres and at the same pace. On track, A cannot get past.' },
      { title: 'A stops first', text: 'Into the pits, all four tyres changed in about 2 seconds, and back out. On the way, A loses time and drops well behind B.' },
      { title: 'On fresh tyres, A is faster', text: 'Every lap, A takes a chunk out of the gap. B is still on worn tyres.' },
      { title: 'B stops later', text: 'Now it is B who loses the pit-stop time.' },
      { title: 'A comes out ahead: the undercut', text: 'A gained the place without overtaking on track. The opposite strategy, stopping later to use the clear track, is called the overcut.' },
    ],
    more: (
      <>
        The time lost in a stop is the slower run down the pit lane (80 km/h limit) plus the time stationary. With the{' '}
        <b>safety car</b> out, everyone is driving slowly and stopping costs much less: that is why so many drivers pit then.
        The animation runs faster than real time.
      </>
    ),
    practice: {
      text: 'In Las Vegas, on lap 18, Hamilton was 7th and Norris 8th. Norris stopped on lap 19 and Hamilton on lap 20. Two laps later, Norris was 6th and Hamilton 14th.',
      label: 'See the Las Vegas pit stops',
      destination: 'Sessions › Las Vegas 2026 › Race › Pit stops',
    },
  },
  'carro-2026': {
    title: 'The 2026 car',
    teaser: 'An engine that is almost half electric and wings that change between straights and corners.',
    stat: { value: '350 kW', label: 'from the electric motor, almost three times as much as before' },
    summary: 'In 2026, almost half the power comes from the electric motor, and the wings change position between straights and corners.',
    steps: [
      { title: 'On the straight, the wings open', text: 'The flaps on the front and rear wings open. The car cuts through the air with less drag and picks up speed.' },
      { title: 'The electric motor pushes too', text: 'The combustion engine and the electric motor work together. The electric one reaches 350 kW, almost three times what it was.' },
      { title: 'Under braking, the battery recharges', text: 'When the driver brakes, the electric motor turns into a generator: the braking energy goes back into the battery.' },
      { title: 'In the corner, the wings close', text: 'Closed, the wings push the car into the ground. With more grip, it takes the corner faster.' },
    ],
    more: (
      <>
        The fuel is 100% sustainable. The part that recovered energy from the turbo (MGU-H) is gone, and energy now comes only
        from braking. That is why managing the battery around the lap has become a central part of racing.
      </>
    ),
    practice: {
      text: 'In apexView’s telemetry you can see where each driver accelerates and where they brake. Those braking zones are where the battery recharges.',
      label: 'See the telemetry from Qatar practice 2',
      destination: 'Sessions › Qatar 2026 › Practice 2 › Telemetry',
    },
  },
  bandeiras: {
    title: 'Flags and the safety car',
    teaser: 'What each flag tells drivers to do and why the safety car bunches up the race.',
    stat: { value: 'Laps 17 to 25', label: 'under the safety car in Las Vegas' },
    summary: 'Flags tell drivers what is happening on track. The safety car is the car that holds the pack when there is danger.',
    steps: [
      { title: 'Green: track clear', text: 'Normal racing, everyone at their own pace, with gaps between the cars.' },
      { title: 'Yellow: danger in that section', text: 'Something happened there, such as a stopped car. Overtaking is banned and drivers must slow down.' },
      { title: 'The safety car comes out', text: 'To recover the car safely, the safety car goes out in front of the leader. Nobody may overtake.' },
      { title: 'The pack bunches up', text: 'Everyone drives slowly behind it and the gaps disappear: whoever was 20 seconds behind closes right up on the car ahead.' },
      { title: 'Restart', text: 'The safety car leaves the track, the green flag returns and the race restarts with everyone together.' },
    ],
    more: (
      <>
        <span className="gd-flag"><i style={{ background: '#34d399' }} /><b>Green</b> track clear</span>
        <span className="gd-flag"><i style={{ background: '#f5c84c' }} /><b>Yellow</b> danger, no overtaking</span>
        <span className="gd-flag"><i style={{ background: '#3b82f6' }} /><b>Blue</b> let through the car about to lap you</span>
        <span className="gd-flag"><i style={{ background: '#e10600' }} /><b>Red</b> race stopped, everyone to the pits</span>
        <span className="gd-flag"><i className="chequered" /><b>Chequered</b> finish</span>
        <span className="gd-flag"><i className="black-white" /><b>Black and white</b> warning</span>
        There is also the <b>virtual safety car</b> (VSC): no car comes out, but everyone slows to a set speed and the gaps stay
        the same.
      </>
    ),
    practice: {
      text: 'In Las Vegas, the safety car was out from lap 17 to 25. On lap 19, 16 drivers used it to pit: with the pack going slowly, the stop cost less.',
      label: 'See the safety car on the positions chart',
      destination: 'Sessions › Las Vegas 2026 › Race › Positions lap by lap',
    },
  },
  ultrapassagem: {
    title: 'Overtaking',
    teaser: 'Dirty air, slipstream and the extra energy for whoever is within 1 second.',
    stat: { value: '+14 places', label: 'for Piastri in Las Vegas, from 17th to 3rd' },
    summary: 'Following closely is hard because of dirty air. On the straight, the slipstream and the extra energy help the chasing car get by.',
    steps: [
      { title: 'In the corner, the air gets dirty', text: 'The car ahead leaves turbulent air. The one behind loses grip, slides and drops back a little.' },
      { title: 'On the straight, the slipstream helps', text: 'Right behind another car there is less air pushing back. The chasing car picks up speed.' },
      { title: 'Within 1 s: extra energy', text: 'If they are within 1 second at the detection point, the driver behind gets extra electric energy: overtake mode.' },
      { title: 'Side by side before braking', text: 'Faster now, they pull out of the slipstream, draw alongside and complete the move under braking for the next corner.' },
    ],
    more: (
      <>
        Until 2025, that help was <b>DRS</b>, which opened the rear wing of any car within 1 second. In 2026 everyone opens their
        wings on the straights, and the attacker’s advantage is now the extra energy.
      </>
    ),
    practice: {
      text: 'In Las Vegas, Piastri started 17th and finished 3rd: he gained 14 places, the biggest climb of the race.',
      label: 'See Piastri’s duel in Las Vegas',
      destination: 'Sessions › Las Vegas 2026 › Race › Duel (PIA × NOR)',
    },
  },
  telemetria: {
    title: 'Reading telemetry',
    teaser: 'Speed, throttle, brake and the gap between two drivers, point by point.',
    stat: { value: '0.258 s', label: 'between Antonelli and Verstappen in qualifying' },
    summary: 'Telemetry shows, metre by metre, what each driver did on the lap. Comparing two drivers shows where one gains on the other.',
    steps: [
      { title: 'Speed: every dip is a corner', text: 'The chart runs from the start to the end of the lap. Where the line drops, the driver braked for a corner.' },
      { title: 'Throttle and brake', text: 'Below, the green band shows how much the driver is on the throttle and the red one, when they brake.' },
      { title: 'The cumulative delta', text: 'The last line adds up, point by point, how far B is behind (above zero) or ahead of A.' },
      { title: 'At the end, the lap gap', text: 'The last point on that line is the difference between the two lap times.' },
    ],
    more: (
      <>
        The Sessions screen has other charts: <b>mini sectors</b> split the track into pieces and colour each one with whoever was
        fastest there, and the <b>gap to leader</b> shows, lap by lap, how many seconds each driver is behind P1. The curve is an
        illustration.
      </>
    ),
    practice: {
      text: 'Antonelli and Verstappen in Las Vegas qualifying: their laps were 0.258 s apart. The telemetry shows in which corners that gap appeared.',
      label: 'Compare Antonelli and Verstappen',
      destination: 'Sessions › Las Vegas 2026 › Qualifying › Telemetry (ANT × VER)',
    },
  },
  numeros: {
    title: 'Fun numbers',
    teaser: 'G-forces, glowing brakes and what a driver’s body goes through.',
    stat: { value: 'up to ~5 G', label: 'under the hardest braking' },
    summary: 'An F1 car takes the driver’s body and its parts to extremes no road car comes close to.',
    steps: [
      { title: 'Up to ~5 G under braking', text: 'Under heavy braking, the driver’s body is thrown forward with about 5 times its own weight.' },
      { title: 'Brakes above 1,000 °C', text: 'The carbon discs glow red hot. They only work well when they are hot.' },
      { title: 'Heart at ~170 beats', text: 'During the race, the driver’s heart runs at 150 to 180 beats per minute, for almost two hours.' },
      { title: 'Up to ~3 kg of sweat', text: 'In hot races, such as Qatar, a driver can lose 2 to 3 kg in sweat alone.' },
    ],
    more: <>The numbers vary by track and by driver: they are orders of magnitude, not measurements from a specific race.</>,
    practice: {
      text: 'In Las Vegas qualifying, the highest speed recorded was Piastri’s: 323 km/h at the speed trap.',
      label: 'See the qualifying highlights',
      destination: 'Sessions › Las Vegas 2026 › Qualifying › Highlights',
    },
  },
}

export const CATEGORY_EN: Record<string, string> = {
  Começando: 'Getting started',
  'O carro': 'The car',
  'A corrida': 'The race',
  'Lendo o apexView': 'Reading apexView',
}
