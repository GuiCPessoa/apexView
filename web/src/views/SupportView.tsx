import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { t } from '../lib/i18n'
import { pixPayload, type PixInfo } from '../lib/pix'
import { SUPPORT_KOFI_USER, SUPPORT_PIX } from '../lib/support'
import './support.css'

/** Apoiar: formas de ajudar o projeto a continuar (Pix e Ko-fi). Opcional, sem paywall. */
export default function SupportView() {
  const { key, name, city } = SUPPORT_PIX
  const pix = key && name && city ? SUPPORT_PIX : null
  const kofi = SUPPORT_KOFI_USER.trim()
  const none = !pix && !kofi

  return (
    <section className="support">
      <div className="kicker">{t('Apoiar', 'Support')}</div>
      <h1>{t('Ajude o apexView a continuar', 'Help apexView keep going')}</h1>
      <p className="muted support-lead">
        {t(
          'O apexView é gratuito e feito por uma pessoa só, nas horas livres. Se ele te ajuda a acompanhar a F1, uma contribuição ajuda a manter o projeto no ar e a evoluir. Não é obrigatória: o site continua igual para todo mundo.',
          'apexView is free and built by one person in spare time. If it helps you follow F1, a contribution helps keep the project online and growing. It is optional: the site stays the same for everyone.',
        )}
      </p>

      <div className="support-grid">
        {pix && <PixCard info={pix} />}
        {kofi && (
          <article className="card support-card">
            <h2>Ko-fi</h2>
            <p className="muted">
              {t(
                'Contribuição pontual pelo site do Ko-fi, com cartão ou PayPal.',
                'One-off contribution on Ko-fi, by card or PayPal.',
              )}
            </p>
            <a
              className="btn"
              href={`https://ko-fi.com/${encodeURIComponent(kofi)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('Apoiar no Ko-fi', 'Support on Ko-fi')}
            </a>
          </article>
        )}
        {none && (
          <p className="notice">{t('Em breve. Obrigado pelo interesse!', 'Coming soon. Thanks for your interest!')}</p>
        )}
      </div>
    </section>
  )
}

/** Cartão do Pix: QR code gerado no navegador e código "copia e cola" com botão de copiar. */
function PixCard({ info }: { info: PixInfo }) {
  const code = pixPayload(info)
  const [qr, setQr] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(code, { margin: 1, width: 220, color: { dark: '#000000', light: '#ffffff' } })
      .then((url) => !cancelled && setQr(url))
      .catch(() => !cancelled && setQr(null))
    return () => {
      cancelled = true
    }
  }, [code])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // sem permissão de área de transferência: o usuário copia na mão do campo abaixo
    }
  }

  return (
    <article className="card support-card">
      <h2>Pix</h2>
      <p className="muted">
        {t('Sem taxa de plataforma. Escaneie o QR code no app do banco ou copie o código.', 'No platform fee. Scan the QR code in your banking app or copy the code.')}
      </p>
      {qr && <img className="support-qr" src={qr} alt={t('QR code do Pix', 'Pix QR code')} width={220} height={220} />}
      <label className="support-label" htmlFor="pix-code">
        {t('Pix copia e cola', 'Pix copy and paste')}
      </label>
      <div className="support-copy">
        <input id="pix-code" className="support-input" readOnly value={code} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn" onClick={copy}>
          {copied ? t('Copiado!', 'Copied!') : t('Copiar', 'Copy')}
        </button>
      </div>
    </article>
  )
}
