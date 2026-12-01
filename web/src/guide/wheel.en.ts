// Volante do Guia em inglês: os textos de cada comando de wheel.ts, pelo id.
export interface WheelText {
  name: string
  short: string
  when: string
  rule?: string
  what: string
  does: string
  example: string
}

export const WHEEL_EN: Record<string, WheelText> = {
  visor: {
    name: 'Display',
    short: 'central screen',
    when: 'All the time',
    what: 'The screen in the middle of the wheel. It is the car’s dashboard.',
    does: 'Shows the gear, the speed and the delta: the gap to the driver’s best lap, green if they are faster and red if slower. It also shows the battery charge and messages from the team.',
    example: 'On a qualifying lap, the driver checks the delta out of every corner to know whether the lap is going well.',
  },
  luzes: {
    name: 'Shift lights',
    short: 'LEDs on top',
    when: 'Every time they accelerate',
    what: 'The row of lights above the display and the columns of lights on both sides.',
    does: 'The top lights come on one by one as the engine revs higher. When the whole row is lit, it is exactly the moment to change up. The side lights act as warnings, for example for a yellow flag.',
    example: 'At the start, the driver changes gear by watching the lights, without having to read any number.',
  },
  borboletas: {
    name: 'Paddles and clutch',
    short: 'behind the wheel',
    when: 'All the time',
    what: 'Levers behind the wheel, within reach of the fingers. Through the gap on the left you can see the tip of one.',
    does: 'The upper ones change gear: pulling the right one shifts up and the left one shifts down. The lower ones are the clutch. The car has no clutch pedal: the clutch is only used to pull away from a standstill.',
    example: 'At the start, the driver holds the clutch, revs up and gradually releases the lever so the car pulls away without wheelspin.',
  },
  ov: {
    name: 'Overtake',
    short: 'OV',
    when: 'Attacking or defending',
    rule: '2021 wheel',
    what: 'The purple OV button, for overtake.',
    does: 'Releases, for a few seconds, the extra energy stored in the battery. The car gains power on the straight. Afterwards, the battery needs recharging.',
    example: 'In 2026 this idea became overtake mode: the extra energy is only released for a car within 1 second of the one ahead.',
  },
  n: {
    name: 'Neutral',
    short: 'N',
    when: 'Rarely',
    what: 'The green N button.',
    does: 'Puts the gearbox in neutral, with no gear engaged, so the wheels spin freely.',
    example: 'When the car stops on track with a problem, the driver presses N so the marshals can push it.',
  },
  bbal: {
    name: 'Brake balance',
    short: 'BRAKE BAL',
    when: 'Several times a lap',
    what: 'The BRAKE BAL rotary on the right-hand edge, where the thumb reaches it without letting go of the wheel.',
    does: 'Splits the braking force between the front and rear wheels. More to the front: the car is stable but reluctant to turn. More to the rear: the car turns better but the rear can step out.',
    example: 'Before a slow corner, the driver moves the brakes slightly rearwards and, on the next straight, back forwards.',
  },
  entry: {
    name: 'Entry differential',
    short: 'ENTRY',
    when: 'Depending on the corner and the tyre',
    what: 'The ENTRY rotary on the left-hand edge, under the thumb.',
    does: 'In a corner, the outside wheel travels further than the inside one and has to spin faster. The differential controls how much freedom each wheel has. This rotary adjusts it on corner entry.',
    example: 'Looser, the car turns in easily. Tighter, the rear stays planted under braking.',
  },
  multi: {
    name: 'Multi-function selector',
    short: 'coloured centre',
    when: 'When the team asks for a change',
    what: 'The coloured selector in the centre, with names such as TYRE, BBAL (brakes), DAMP and SHIFT (gearbox).',
    does: 'It works like a menu: the driver turns it to the system they want to change and sets the value with the +1 and +10/−1 buttons. The result appears on the display.',
    example: 'The engineer says “SHIFT 3” on the radio. The driver turns the selector to SHIFT and presses +1 until it reaches 3.',
  },
  ajuste: {
    name: 'Adjustment buttons',
    short: '+10/−1 and +1',
    when: 'Together with the centre selector',
    what: 'The +10/−1 button on the left and the +1 on the right.',
    does: 'Change the value of the system chosen on the centre selector: +1 and −1 in small steps, +10 to jump quickly.',
    example: 'To go from map 2 to 5, the driver presses +1 three times.',
  },
  soc: {
    name: 'Battery charge',
    short: 'SOC',
    when: 'Throughout the race',
    what: 'The SOC selector, for state of charge: the battery charge.',
    does: 'Tells the car how much charge to try to keep in the battery. Higher: the car saves energy for later. Lower: it spends it now.',
    example: 'Before attacking a rival, the driver saves charge for a few laps to have energy for the overtake.',
  },
  rch: {
    name: 'Recharge',
    short: 'RCH',
    when: 'When the battery is low',
    what: 'The orange RCH button, for recharge.',
    does: 'Switches on a mode where the car recovers more energy under braking and lifting off. The battery fills faster, but the car is a little slower.',
    example: 'After draining the battery defending a position, the driver recharges for a lap or two.',
  },
  pu: {
    name: 'Engine modes',
    short: 'PU',
    when: 'Throughout the race',
    what: 'The PU selector, for power unit: the combustion engine and the electric motor together.',
    does: 'Chooses the engine mode, from the most powerful to the most economical. The strong modes use more fuel and wear the engine.',
    example: 'In qualifying, maximum mode. In the race, a more economical mode to reach the end with enough fuel.',
  },
  torque: {
    name: 'Torque map',
    short: 'TORQUE',
    when: 'Depending on the track and the tyre',
    what: 'The TORQUE selector.',
    does: 'Changes how the engine’s power reaches the wheels when the driver presses the throttle: smoothly or aggressively.',
    example: 'In the rain or on worn tyres, the driver picks a smoother map so the wheels don’t spin out of the corners.',
  },
  scenario: {
    name: 'Scenarios',
    short: 'SCENARIO',
    when: 'At special moments',
    what: 'The SCENARIO selector.',
    does: 'Stores ready-made sets of settings prepared by the engineers. One turn changes several things at once instead of adjusting them one by one.',
    example: 'Behind the safety car, one scenario can change engine, energy and brakes all at once.',
  },
  pit: {
    name: 'Pit limiter',
    short: 'PIT',
    when: 'Entering and leaving the pits',
    what: 'The yellow PIT button.',
    does: 'Locks the car’s speed at the pit lane limit, usually 80 km/h. Going over the limit, even slightly, brings a penalty.',
    example: 'The driver presses it just after the pit entry line and releases it at the exit line.',
  },
  radio: {
    name: 'Radio',
    short: 'R',
    when: 'To talk to the team',
    what: 'The red R button.',
    does: 'While the button is held, the helmet microphone is on and the driver talks to the engineer. Listening needs no button.',
    example: '“The rear tyres are gone”: the driver presses R to tell the team and ask to pit.',
  },
  ok: {
    name: 'Confirm',
    short: 'OK',
    when: 'When changing a setting',
    what: 'The white OK button.',
    does: 'Confirms a choice made on the display or answers a team request without speaking.',
    example: 'The team sends “BOX THIS LAP?” to the display and the driver confirms by pressing OK.',
  },
}
