import { useEffect, useRef, useState } from 'react'
import { AVATAR_COLORS, AVATAR_PX, PHOTO_MAX_CHARS, PHOTO_MAX_MB, nickProblem, suggestNick, type Profile } from '../lib/bolao'
import { errorCode, nickTaken, saveProfile } from '../lib/bolaoStore'
import { locale, t } from '../lib/i18n'

interface Props {
  uid: string
  /** perfil atual (null = criando) */
  profile: Profile | null
  /** nome da conta Google, para sugerir o apelido */
  suggestion: string | null
  onSaved: (p: Profile) => void
  onClose: () => void
  onSignOut: () => void
}

interface Crop {
  img: ImageBitmap
  zoom: number
  x: number
  y: number
}

const fmtMb = (b: number) => (b / 1048576).toLocaleString(locale(), { maximumFractionDigits: 1 })

/** Foto recortada em data URL leve: WebP, ou JPEG onde o navegador não gera WebP (Safari). */
function encode(canvas: HTMLCanvasElement): string | null {
  for (const q of [0.85, 0.7, 0.55, 0.4]) {
    let url = canvas.toDataURL('image/webp', q)
    if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', q)
    if (url.length <= PHOTO_MAX_CHARS) return url
  }
  return null
}

/** Perfil do Bolão: foto (recortada em 256 × 256 no navegador), cor e apelido único. */
export default function BolaoProfile({ uid, profile, suggestion, onSaved, onClose, onSignOut }: Props) {
  const [nick, setNick] = useState(profile?.nick ?? suggestNick(suggestion))
  const [color, setColor] = useState(profile?.color ?? AVATAR_COLORS[0])
  const [photo, setPhoto] = useState<string | null>(profile?.photo ?? null)
  const [crop, setCrop] = useState<Crop | null>(null)
  const [photoMsg, setPhotoMsg] = useState<{ text: string; kind?: 'ok' | 'err' }>({ text: '' })
  const [taken, setTaken] = useState<{ nick: string; taken: boolean } | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState('')
  const [over, setOver] = useState(false)
  const [dragging, setDragging] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  const nickRef = useRef<HTMLInputElement>(null)

  const value = nick.trim()
  const problem = nickProblem(value)
  const same = !!profile && profile.nick.toLowerCase() === value.toLowerCase()

  // o apelido já é de outra pessoa? (consulta ao parar de digitar)
  useEffect(() => {
    if (problem || same) return
    let stop = false
    const id = setTimeout(() => {
      nickTaken(value, uid)
        .then((x) => !stop && setTaken({ nick: value, taken: x }))
        .catch(() => !stop && setTaken(null))
    }, 350)
    return () => {
      stop = true
      clearTimeout(id)
    }
  }, [value, problem, same, uid])

  useEffect(() => {
    const id = setTimeout(() => nickRef.current?.focus(), 50)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(id)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  // desenha a foto (recorte novo ou a salva)
  useEffect(() => {
    const cv = canvasRef.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    ctx.clearRect(0, 0, AVATAR_PX, AVATAR_PX)
    if (crop) {
      const { img, zoom } = crop
      const side = Math.min(img.width, img.height) / zoom
      const sx = (img.width - side) / 2 - crop.x
      const sy = (img.height - side) / 2 - crop.y
      ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_PX, AVATAR_PX)
    } else if (photo) {
      const im = new Image()
      im.onload = () => ctx.drawImage(im, 0, 0, AVATAR_PX, AVATAR_PX)
      im.src = photo
    }
  }, [crop, photo])

  // limita o arrasto para a foto sempre cobrir o círculo
  const clampCrop = (c: Crop): Crop => {
    const side = Math.min(c.img.width, c.img.height) / c.zoom
    const mx = (c.img.width - side) / 2
    const my = (c.img.height - side) / 2
    return { ...c, x: Math.max(-mx, Math.min(mx, c.x)), y: Math.max(-my, Math.min(my, c.y)) }
  }

  async function takeFile(file: File | undefined) {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
      return setPhotoMsg({ text: t('Formato não aceito. Use JPG, PNG ou WebP.', 'Format not accepted. Use JPG, PNG or WebP.'), kind: 'err' })
    if (file.size > PHOTO_MAX_MB * 1048576)
      return setPhotoMsg({
        text: t(`A foto tem ${fmtMb(file.size)} MB. O limite é ${PHOTO_MAX_MB} MB.`, `The photo is ${fmtMb(file.size)} MB. The limit is ${PHOTO_MAX_MB} MB.`),
        kind: 'err',
      })
    try {
      const img = await createImageBitmap(file)
      if (img.width < 64 || img.height < 64) return setPhotoMsg({ text: t('A foto é pequena demais (mínimo 64 × 64).', 'The photo is too small (minimum 64 × 64).'), kind: 'err' })
      setCrop({ img, zoom: 1, x: 0, y: 0 })
      setPhotoMsg({ text: t('Arraste a foto no círculo para enquadrar e use o zoom.', 'Drag the photo in the circle to frame it and use the zoom.'), kind: 'ok' })
    } catch {
      setPhotoMsg({ text: t('Não deu para abrir essa imagem.', "Couldn't open that image."), kind: 'err' })
    }
  }

  const takenNow = !problem && !same && taken?.nick === value && taken.taken
  const checking = !problem && !same && taken?.nick !== value
  const nickMsg = problem
    ? { text: problem, kind: value ? 'err' : '' }
    : same
      ? { text: t('Seu apelido atual.', 'Your current nickname.'), kind: 'ok' }
      : takenNow
        ? { text: t(`@${value} já está em uso.`, `@${value} is taken.`), kind: 'err' }
        : checking
          ? { text: t('Conferindo…', 'Checking…'), kind: '' }
          : { text: t(`✓ @${value} está livre.`, `✓ @${value} is available.`), kind: 'ok' }
  const canSave = !problem && !takenNow && !checking && !saving

  async function save() {
    if (!canSave) return
    let finalPhoto = photo
    if (crop && canvasRef.current) {
      finalPhoto = encode(canvasRef.current)
      if (!finalPhoto) return setPhotoMsg({ text: t('Não deu para reduzir essa foto. Tente outra.', "Couldn't shrink that photo. Try another one."), kind: 'err' })
    }
    const next: Profile = { nick: value, color, photo: finalPhoto }
    setSaving(true)
    setSaveErr('')
    try {
      await saveProfile(uid, next, profile?.nick ?? null)
      onSaved(next)
    } catch (e) {
      const code = errorCode(e)
      setSaveErr(
        code === 'permission-denied'
          ? t('Esse apelido acabou de ser escolhido por outra pessoa. Tente outro.', 'Someone just took that nickname. Try another.')
          : t('Não deu para salvar agora. Confira a conexão e tente de novo.', "Couldn't save right now. Check your connection and try again."),
      )
    } finally {
      setSaving(false)
    }
  }

  const hasPicture = !!crop || !!photo
  return (
    <div className="bl-modal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bl-sheet" role="dialog" aria-modal="true" aria-labelledby="bl-profile-title">
        <button type="button" className="bl-x" onClick={onClose} aria-label={t('Fechar', 'Close')}>
          ×
        </button>
        <h2 id="bl-profile-title">{profile ? t('Editar perfil', 'Edit profile') : t('Crie seu perfil', 'Create your profile')}</h2>
        <p>{t('É assim que você aparece no ranking. Dá para mudar depois.', 'This is how you show up in the ranking. You can change it later.')}</p>
        <div className="bl-avatar-edit">
          <div
            className={`bl-avatar-big${dragging ? ' drag' : ''}${crop ? ' can-drag' : ''}`}
            style={{ background: color }}
            onPointerDown={(e) => {
              if (!crop) return
              drag.current = { x: e.clientX, y: e.clientY, ox: crop.x, oy: crop.y }
              e.currentTarget.setPointerCapture(e.pointerId)
              setDragging(true)
            }}
            onPointerMove={(e) => {
              const d = drag.current
              if (!d || !crop) return
              const k = Math.min(crop.img.width, crop.img.height) / crop.zoom / e.currentTarget.clientWidth
              setCrop(clampCrop({ ...crop, x: d.ox + (e.clientX - d.x) * k, y: d.oy + (e.clientY - d.y) * k }))
            }}
            onPointerUp={() => {
              drag.current = null
              setDragging(false)
            }}
          >
            <canvas ref={canvasRef} width={AVATAR_PX} height={AVATAR_PX} hidden={!hasPicture} />
            {!hasPicture && <span>{(value[0] ?? '?').toUpperCase()}</span>}
          </div>
          <div className="bl-avatar-side">
            <div className="bl-row">
              <label className="bl-btn on">
                {t('Escolher foto', 'Choose photo')}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(e) => {
                    void takeFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              {hasPicture && (
                <button
                  type="button"
                  className="bl-btn"
                  onClick={() => {
                    setCrop(null)
                    setPhoto(null)
                    setPhotoMsg({ text: '' })
                  }}
                >
                  {t('Remover', 'Remove')}
                </button>
              )}
            </div>
            <small>{t(`JPG, PNG ou WebP · até ${PHOTO_MAX_MB} MB`, `JPG, PNG or WebP · up to ${PHOTO_MAX_MB} MB`)}</small>
            {crop && (
              <input
                type="range"
                min={1}
                max={3}
                step={0.01}
                value={crop.zoom}
                aria-label={t('Zoom da foto', 'Photo zoom')}
                onChange={(e) => setCrop(clampCrop({ ...crop, zoom: Number(e.target.value) }))}
              />
            )}
            {!hasPicture && (
              <>
                <small>{t('Sem foto, aparece a sua inicial na cor escolhida.', 'Without a photo, your initial shows in the chosen color.')}</small>
                <div className="bl-colors" role="group" aria-label={t('Cor', 'Color')}>
                  {AVATAR_COLORS.map((c) => (
                    <button key={c} type="button" style={{ background: c }} className={c === color ? 'on' : undefined} aria-pressed={c === color} aria-label={c} onClick={() => setColor(c)} />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        <div
          className={`bl-drop${over ? ' over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            void takeFile(e.dataTransfer.files[0])
          }}
        >
          {t('Ou arraste uma foto para cá', 'Or drop a photo here')}
        </div>
        <div className={`bl-msg ${photoMsg.kind ?? ''}`} aria-live="polite">
          {photoMsg.text}
        </div>
        <div className="bl-field">
          <label htmlFor="bl-nick">{t('Apelido', 'Nickname')}</label>
          <div className="bl-inp">
            <span>@</span>
            <input id="bl-nick" ref={nickRef} maxLength={20} autoComplete="off" spellCheck={false} value={nick} onChange={(e) => setNick(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
            <span className="bl-count">{value.length}/20</span>
          </div>
        </div>
        <div className={`bl-msg ${nickMsg.kind}`} aria-live="polite">
          {nickMsg.text}
        </div>
        <button type="button" className="bl-save" disabled={!canSave} onClick={save}>
          {saving ? t('Salvando…', 'Saving…') : t('Salvar perfil', 'Save profile')}
        </button>
        {saveErr && <div className="bl-msg err">{saveErr}</div>}
        <p className="bl-fine">
          {t(
            'A foto é recortada em quadrado e reduzida para 256 × 256 antes de ser enviada. Seu e-mail não aparece para ninguém.',
            'The photo is cropped square and shrunk to 256 × 256 before upload. Your email is never shown.',
          )}
        </p>
        <button type="button" className="bl-link" onClick={onSignOut}>
          {t('Sair da conta', 'Sign out')}
        </button>
      </div>
    </div>
  )
}
