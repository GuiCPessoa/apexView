import { describe, expect, it } from 'vitest'
import type { DriverCareer } from '../types/data'
import { careerRates, flag, listDrivers } from './drivers'

const d = (p: Partial<DriverCareer>): DriverCareer =>
  ({ givenName: 'X', familyName: 'Y', team: 'T', code: 'XYZ', position: 1, titles: [], wins: 0, podiums: 0, starts: 10,
     careerPoints: 0, dateOfBirth: '2000-01-01', ...p }) as DriverCareer

const grid = [
  d({ id: 'ant', familyName: 'Antonelli', position: 1, titles: [2026], wins: 10, starts: 46, dateOfBirth: '2006-08-25' }),
  d({ id: 'ham', familyName: 'Hamilton', position: 4, titles: [2008, 2014], wins: 106, starts: 402, dateOfBirth: '1985-01-07' }),
  d({ id: 'hul', familyName: 'Hülkenberg', team: 'Audi', position: 15, wins: 0, starts: 276, dateOfBirth: '1987-08-19' }),
]

describe('listDrivers', () => {
  it('ordena e busca sem acento', () => {
    expect(listDrivers(grid, 'championship', '').map((x) => x.id)).toEqual(['ant', 'ham', 'hul'])
    expect(listDrivers(grid, 'titles', '').map((x) => x.id)).toEqual(['ham', 'ant', 'hul'])
    expect(listDrivers(grid, 'starts', '').map((x) => x.id)).toEqual(['ham', 'hul', 'ant'])
    expect(listDrivers(grid, 'youngest', '').map((x) => x.id)).toEqual(['ant', 'hul', 'ham'])
    expect(listDrivers(grid, 'name', 'hulk').map((x) => x.id)).toEqual(['hul'])
    expect(listDrivers(grid, 'name', 'audi').map((x) => x.id)).toEqual(['hul'])
  })
})

describe('flag e taxas', () => {
  it('bandeira pelo código do país', () => {
    expect(flag('NL')).toBe('🇳🇱')
    expect(flag(null)).toBe('')
    expect(flag('nl')).toBe('')
  })
  it('taxas por largada', () => {
    const r = careerRates(d({ wins: 25, podiums: 50, starts: 100, careerPoints: 1250 }))
    expect(r).toEqual({ winRate: 25, podiumRate: 50, pointsPerStart: 12.5 })
    expect(careerRates(d({ starts: 0, wins: 0 })).winRate).toBe(0)
  })
})
