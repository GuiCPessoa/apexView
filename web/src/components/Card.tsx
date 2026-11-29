import type { ReactNode } from 'react'
import { HelpButton } from '../guide/help'

interface Props {
  title: string
  /** Texto ou controles à direita do título. */
  aside?: ReactNode
  /** Colunas ocupadas na grade de 12 (no celular tudo vira uma coluna). */
  span?: 4 | 6 | 8 | 12
  /** Área na grade da tela Sessões (grid-area); no lugar de `span`. */
  area?: string
  id?: string
  className?: string
  /** tema do Guia aberto pelo botão "?" ao lado do título */
  help?: string
  children: ReactNode
}

/** Cartão do painel da sessão. */
export default function Card({ title, aside, span, area, id, className, help, children }: Props) {
  return (
    <section
      id={id}
      className={`card ${span ? `span-${span}` : 'in-grid'} ${className ?? ''}`}
      style={area ? { gridArea: area } : undefined}
    >
      <header className="card-head">
        <h2>
          {title}
          {help && <HelpButton topic={help} />}
        </h2>
        {aside && <div className="card-aside">{aside}</div>}
      </header>
      {children}
    </section>
  )
}
