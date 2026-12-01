import { t } from './i18n'
/** Compostos de pneu: nome em português, letra no padrão da F1 (S/M/H/I/W) e classe CSS. */
export const COMPOUND: Record<string, { label: string; letter: string; className: string }> = {
  SOFT: { get label() { return t('Macio', 'Soft') }, letter: 'S', className: 'soft' },
  MEDIUM: { get label() { return t('Médio', 'Medium') }, letter: 'M', className: 'medium' },
  HARD: { get label() { return t('Duro', 'Hard') }, letter: 'H', className: 'hard' },
  INTERMEDIATE: { get label() { return t('Intermediário', 'Intermediate') }, letter: 'I', className: 'inter' },
  WET: { get label() { return t('Chuva', 'Wet') }, letter: 'W', className: 'wet' },
}
