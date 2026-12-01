// Fotos oficiais dos pilotos (recorte de corpo inteiro, fundo transparente), preparadas por
// pipeline/prepare_images.py em web/public/drivers/{SIGLA}.avif. Piloto sem foto: a imagem some
// (ou vira silhueta no círculo do rosto), sem quebrar o layout.
import { useState, type CSSProperties, type ReactNode } from 'react'
import { driverPhotoUrl } from '../lib/h2h'

const SILHOUETTE = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="8" r="4.2" />
    <path d="M3.5 22c.6-5 4-8 8.5-8s7.9 3 8.5 8z" />
  </svg>
)

/** Corpo do piloto, recortado pelo contêiner (a classe define tamanho, corte e esmaecido). Sem foto, `fallback`. */
export function DriverCutout({ code, className, fallback = null }: { code: string; className: string; fallback?: ReactNode }) {
  return <Cutout key={code} code={code} className={className} fallback={fallback} />
}

function Cutout({ code, className, fallback }: { code: string; className: string; fallback: ReactNode }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <>{fallback}</>
  return (
    <span className={className}>
      <img src={driverPhotoUrl(code)} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
    </span>
  )
}

/** Rosto do piloto num círculo; sem foto, uma silhueta. `ring` é a cor do anel. */
export function DriverFace({ code, className, ring }: { code: string; className: string; ring?: string }) {
  return <Face key={code} code={code} className={className} ring={ring} />
}

function Face({ code, className, ring }: { code: string; className: string; ring?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={`${className} ${failed ? 'none' : ''}`} style={ring ? ({ '--ring': ring } as CSSProperties) : undefined}>
      {failed ? SILHOUETTE : <img src={driverPhotoUrl(code)} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />}
    </span>
  )
}
