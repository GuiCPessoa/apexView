/**
 * Pix "copia e cola" (BR Code estático, sem valor fixo): o código que o app do banco lê no QR.
 * Função pura, sem dependências. Especificação: manual do BR Code do Banco Central.
 */

export interface PixInfo {
  /** Chave Pix: aleatória (recomendada), e-mail, telefone ou CPF/CNPJ. */
  key: string
  /** Nome do recebedor (até 25 caracteres, sem acentos). */
  name: string
  /** Cidade do recebedor (até 15 caracteres, sem acentos). */
  city: string
  /** Texto opcional que aparece na transferência (até 72 caracteres). */
  description?: string
}

/** Campo no formato ID + tamanho (2 dígitos) + valor. */
const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`

/** Tira acentos e caracteres fora do padrão do BR Code, corta no limite e põe em maiúsculas. */
function plain(text: string, max: number): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 .\-]/g, '')
    .trim()
    .slice(0, max)
    .toUpperCase()
}

/** CRC-16/CCITT-FALSE, o checksum que o Pix exige no fim do código. */
export function crc16(text: string): string {
  let crc = 0xffff
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/** Monta o "Pix copia e cola" para a chave informada. */
export function pixPayload(info: PixInfo): string {
  const account =
    field('00', 'br.gov.bcb.pix') +
    field('01', info.key.trim()) +
    (info.description?.trim() ? field('02', plain(info.description, 72)) : '')
  const body =
    field('00', '01') + // versão do formato
    field('26', account) + // conta Pix
    field('52', '0000') + // categoria do recebedor (não informada)
    field('53', '986') + // moeda: real
    field('58', 'BR') +
    field('59', plain(info.name, 25)) +
    field('60', plain(info.city, 15)) +
    field('62', field('05', '***')) // identificador da transação: sem um específico
  const withCrcHeader = body + '6304'
  return withCrcHeader + crc16(withCrcHeader)
}
