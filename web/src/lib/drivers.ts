// Tela Pilotos: ordenações, busca e números derivados da carreira (data/{ano}/drivers.json).
import type { DriverCareer } from '../types/data'
import { t } from './i18n'

export type DriverSort = 'championship' | 'titles' | 'wins' | 'starts' | 'youngest' | 'name'

export const DRIVER_SORTS: { id: DriverSort; label: string }[] = [
  { id: 'championship', get label() { return t('Campeonato', 'Championship') } },
  { id: 'titles', get label() { return t('Títulos', 'Titles') } },
  { id: 'wins', get label() { return t('Vitórias', 'Wins') } },
  { id: 'starts', get label() { return t('Experiência', 'Experience') } },
  { id: 'youngest', get label() { return t('Mais novos', 'Youngest') } },
  { id: 'name', get label() { return t('Nome', 'Name') } },
]

const COMPARE: Record<DriverSort, (a: DriverCareer, b: DriverCareer) => number> = {
  championship: (a, b) => (a.position ?? 99) - (b.position ?? 99),
  titles: (a, b) => b.titles.length - a.titles.length || b.wins - a.wins,
  wins: (a, b) => b.wins - a.wins || b.podiums - a.podiums,
  starts: (a, b) => b.starts - a.starts,
  youngest: (a, b) => b.dateOfBirth.localeCompare(a.dateOfBirth),
  name: (a, b) => a.familyName.localeCompare(b.familyName, 'pt'),
}

/** Tira acentos e caixa: "hulk" acha "Hülkenberg". */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function listDrivers(drivers: DriverCareer[], sort: DriverSort, query: string): DriverCareer[] {
  const q = fold(query.trim())
  return drivers
    .filter((d) => !q || fold(`${d.givenName} ${d.familyName} ${d.team} ${d.code ?? ''}`).includes(q))
    .sort(COMPARE[sort])
}

/** Bandeira em emoji a partir do código ISO do país ("NL" -> 🇳🇱). */
export function flag(code: string | null): string {
  if (!code || !/^[A-Z]{2}$/.test(code)) return ''
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
}

export interface CareerRates {
  winRate: number // % das largadas
  podiumRate: number
  pointsPerStart: number
}

export function careerRates(d: DriverCareer): CareerRates {
  const n = Math.max(1, d.starts)
  return { winRate: (d.wins / n) * 100, podiumRate: (d.podiums / n) * 100, pointsPerStart: d.careerPoints / n }
}
