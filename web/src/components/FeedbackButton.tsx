import { useRef, useState, type FormEvent } from 'react'
import {
  CONTACT_MAX,
  MESSAGE_MAX,
  buildFeedback,
  messageLongEnough,
  sendFeedback,
  type FeedbackKind,
} from '../lib/feedback'
import { getLang, t } from '../lib/i18n'
import './feedback.css'

type Status = 'idle' | 'sending' | 'sent' | 'error'

const KINDS: { kind: FeedbackKind; label: () => string }[] = [
  { kind: 'bug', label: () => 'Bug' },
  { kind: 'idea', label: () => t('Sugestão', 'Suggestion') },
  { kind: 'other', label: () => t('Outro', 'Other') },
]

/** Botão "Feedback" flutuante e a janela com o formulário. O rascunho fica se a janela for fechada. */
export default function FeedbackButton() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [kind, setKind] = useState<FeedbackKind>('bug')
  const [message, setMessage] = useState('')
  const [contact, setContact] = useState('')
  const [page, setPage] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [tooShort, setTooShort] = useState(false)

  const open = () => {
    setPage(window.location.hash || '#/')
    if (status !== 'sending') setStatus('idle')
    dialog.current?.showModal()
  }
  const close = () => dialog.current?.close()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (status === 'sending') return
    if (!messageLongEnough(message)) return setTooShort(true)
    setStatus('sending')
    try {
      await sendFeedback(buildFeedback({ kind, message, contact, page, lang: getLang() }))
      setMessage('')
      setStatus('sent')
    } catch {
      setStatus('error')
    }
  }

  return (
    <>
      <button type="button" className="feedback-fab" onClick={open} aria-haspopup="dialog">
        Feedback
      </button>
      <dialog
        ref={dialog}
        className="feedback"
        aria-labelledby="feedback-title"
        // as teclas digitadas aqui não podem acionar os atalhos das telas (replay, calendário)
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div className="feedback-box">
          <div className="feedback-head">
            <h2 id="feedback-title">{t('Enviar feedback', 'Send feedback')}</h2>
            <button type="button" className="feedback-x" onClick={close} aria-label={t('Fechar', 'Close')}>
              ✕
            </button>
          </div>

          {status === 'sent' ? (
            <div className="feedback-done" role="status">
              <span aria-hidden="true">✓</span>
              <b>{t('Feedback enviado', 'Feedback sent')}</b>
              <p>{t('Obrigado por ajudar a melhorar o apexView.', 'Thanks for helping improve apexView.')}</p>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <p className="feedback-hint">
                {t('Encontrou um bug ou tem uma ideia? Conte para a gente.', 'Found a bug or have an idea? Tell us.')}
              </p>
              <div className="feedback-kinds" role="group" aria-label={t('Tipo', 'Type')}>
                {KINDS.map((k) => (
                  <button key={k.kind} type="button" aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)}>
                    {k.label()}
                  </button>
                ))}
              </div>
              <label htmlFor="feedback-message">{t('Mensagem', 'Message')}</label>
              <textarea
                id="feedback-message"
                rows={4}
                maxLength={MESSAGE_MAX}
                value={message}
                aria-invalid={tooShort}
                aria-describedby="feedback-error"
                placeholder={t('O que aconteceu? O que você esperava?', 'What happened? What did you expect?')}
                onChange={(e) => {
                  setMessage(e.target.value)
                  setTooShort(false)
                }}
              />
              <div className="feedback-meta">
                <span id="feedback-error" className="feedback-error" aria-live="polite">
                  {tooShort && t('Escreva pelo menos 5 caracteres.', 'Write at least 5 characters.')}
                </span>
                <span>
                  {message.length}/{MESSAGE_MAX}
                </span>
              </div>
              <label htmlFor="feedback-contact">{t('Contato (opcional)', 'Contact (optional)')}</label>
              <input
                id="feedback-contact"
                type="text"
                maxLength={CONTACT_MAX}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={t('E-mail ou @, se quiser resposta', 'Email or @, if you want a reply')}
              />
              <p className="feedback-hint">
                {t(
                  `A página atual (${page}) vai junto para ajudar a reproduzir o problema. Só o criador do site vê o que você envia.`,
                  `The current page (${page}) is sent along to help reproduce the problem. Only the site's creator sees what you send.`,
                )}
              </p>
              <p className="feedback-error" role="alert">
                {status === 'error' &&
                  t(
                    'Não foi possível enviar agora. Sua mensagem continua aqui; tente de novo em instantes.',
                    "Couldn't send right now. Your message is still here; try again in a moment.",
                  )}
              </p>
              <button type="submit" className="btn feedback-send">
                {status === 'sending' ? t('Enviando…', 'Sending…') : t('Enviar', 'Send')}
              </button>
            </form>
          )}
        </div>
      </dialog>
    </>
  )
}
