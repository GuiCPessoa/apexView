import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../lib/i18n'
import { STORY_H, STORY_W } from '../lib/stories'

/**
 * Botão "Compartilhar" de um cartão: abre uma janela com o story (1080 x 1920) e gera o PNG na hora.
 * No celular, "Compartilhar" abre a tela do sistema (Instagram › Stories); onde não dá para
 * compartilhar arquivos, a imagem é baixada.
 */
export function ShareStory({ label, file, render, disabled }: { label: string; file: string; render: () => ReactNode; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="share-btn"
        onClick={(e) => {
          e.stopPropagation()
          setOpen(true)
        }}
        disabled={disabled}
        title={t('Gerar imagem para stories', 'Create a story image')}
        aria-label={t(`Compartilhar: ${label}`, `Share: ${label}`)}
      >
        <ShareIcon />
        <span>{t('Compartilhar', 'Share')}</span>
      </button>
      {open && createPortal(<StoryDialog label={label} file={file} onClose={() => setOpen(false)}>{render()}</StoryDialog>, document.body)}
    </>
  )
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Escala para o story caber na janela (a imagem gerada é sempre 1080 x 1920). */
function fitScale(): number {
  // folgas: margem da tela (2 x 16) + espaçamento e borda da janela (2 x 17)
  const k = Math.min((window.innerHeight - 170) / STORY_H, (window.innerWidth - 68) / STORY_W, 0.42)
  return Math.max(0.16, k)
}

let lib: Promise<typeof import('modern-screenshot')> | null = null

/** PNG do story em tamanho real: copia o story para fora da tela, sem a redução da janela. */
async function renderPng(story: HTMLElement): Promise<Blob> {
  lib ??= import('modern-screenshot')
  const { domToBlob } = await lib
  await document.fonts.ready
  const clone = story.cloneNode(true) as HTMLElement
  clone.style.cssText += ';position:fixed;left:-20000px;top:0;transform:none'
  document.body.append(clone)
  try {
    await Promise.all([...clone.querySelectorAll('img')].map((img) => img.decode().catch(() => (img.style.display = 'none'))))
    return await domToBlob(clone, { width: STORY_W, height: STORY_H, scale: 1, type: 'image/png', backgroundColor: '#0a0a0c' })
  } finally {
    clone.remove()
  }
}

function StoryDialog({ label, file, onClose, children }: { label: string; file: string; onClose: () => void; children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null)
  const first = useRef<HTMLButtonElement>(null)
  const [k, setK] = useState(fitScale)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  useLayoutEffect(() => {
    const onResize = () => setK(fitScale())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  useEffect(() => {
    first.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose])

  const go = async (share: boolean) => {
    const story = stage.current?.querySelector<HTMLElement>('.story')
    if (!story) return
    setBusy(true)
    setNote(t('Gerando a imagem…', 'Creating the image…'))
    try {
      const blob = await renderPng(story)
      const png = new File([blob], file, { type: 'image/png' })
      if (share && navigator.canShare?.({ files: [png] })) {
        await navigator.share({ files: [png], title: label })
        setNote(t('Pronto.', 'Done.'))
      } else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = file
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 4000)
        setNote(
          share
            ? t('Este navegador não compartilha imagens: ela foi baixada.', 'This browser can’t share images: it was downloaded.')
            : t(`Baixado: ${file}`, `Downloaded: ${file}`),
        )
      }
    } catch (e) {
      const err = e as Error
      setNote(err.name === 'AbortError' ? t('Compartilhamento cancelado.', 'Sharing cancelled.') : t(`Não deu certo: ${err.message}`, `Something went wrong: ${err.message}`))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="story-modal" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
      <div className="story-sheet" onClick={(e) => e.stopPropagation()}>
        <header>
          <b>{label}</b>
          <span className="muted">1080 × 1920 · stories</span>
          <button type="button" className="story-x" onClick={onClose} aria-label={t('Fechar', 'Close')}>
            ×
          </button>
        </header>
        <div className="story-stage" ref={stage} style={{ width: STORY_W * k, height: STORY_H * k }}>
          <div style={{ transform: `scale(${k})`, transformOrigin: '0 0', width: STORY_W, height: STORY_H }}>{children}</div>
        </div>
        <div className="story-btns">
          <button ref={first} type="button" className="primary" onClick={() => go(true)} disabled={busy}>
            {t('Compartilhar', 'Share')}
          </button>
          <button type="button" onClick={() => go(false)} disabled={busy}>
            {t('Baixar PNG', 'Download PNG')}
          </button>
        </div>
        <p className="story-note" aria-live="polite">
          {note}
        </p>
      </div>
    </div>
  )
}
