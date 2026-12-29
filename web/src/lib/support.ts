import type { PixInfo } from './pix'

/**
 * Formas de apoiar o projeto. Ficam no código público do site.
 * O bloco Pix só aparece quando chave, nome e cidade estão preenchidos.
 * O botão do Ko-fi só aparece quando o usuário está preenchido.
 */
export const SUPPORT_PIX: PixInfo = {
  key: '7fa89469-2dfa-4967-b1a1-4be40182d528', // chave aleatória
  name: 'Guilherme C. Pessoa Ramos', // nome do titular, como aparece na chave (até 25 caracteres)
  city: 'Recife - PE', // cidade do titular (até 15 caracteres)
}

/** Nome de usuário no Ko-fi (ko-fi.com/USUARIO). */
export const SUPPORT_KOFI_USER = 'guipessoa'
